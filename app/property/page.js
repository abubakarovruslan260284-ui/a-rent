'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR } from '@/lib/format';

const UNIT_TYPES = ['Офис', 'Склад', 'Ресторан', 'Магазин', 'Медицина', 'Образование', 'Спорт', 'Производство', 'Квартира', 'Другое'];

function ObjectView({ properties }) {
  const [propId, setPropId] = useState(properties[0]?.id || null);
  const [view, setView] = useState('chess');
  const [units, setUnits] = useState(null);
  const [leases, setLeases] = useState([]);
  const [charges, setCharges] = useState([]);
  const [services, setServices] = useState([]);
  const [terms, setTerms] = useState([]);
  const [sel, setSel] = useState(null);       // выбранное помещение (карточка)
  const [adding, setAdding] = useState(false);
  const [nu, setNu] = useState({ floor: '1', area: '', rate: '', unit_type: 'Офис' });
  const [settle, setSettle] = useState({ name: '', rent: '', deposit: '', subsidized: false, billing: 'monthly', payday: '5', scheme: 'postpay' });
  const [msg, setMsg] = useState('');
  const [editU, setEditU] = useState(null);   // форма изменения помещения
  const [objEdit, setObjEdit] = useState(false);
  const [objF, setObjF] = useState(null);

  async function load() {
    if (!propId) return;
    const [{ data: u }, { data: l }, { data: c }, { data: sv }] = await Promise.all([
      sb().from('units').select('*').eq('property_id', propId).order('sort'),
      sb().from('leases')
        .select('id, unit_id, monthly_rent, is_subsidized, deposit, status, billing_period, payment_day, payment_scheme, organizations:tenant_org_id(id,name)')
        .eq('status', 'active'),
      sb().from('charges').select('lease_id, plan_amount, fact_amount').eq('property_id', propId),
      sb().from('services').select('id,title').eq('property_id', propId).eq('archived', false),
    ]);
    const ids = (l || []).map((x) => x.id);
    const { data: tm } = ids.length
      ? await sb().from('lease_service_terms').select('lease_id,service_id,mode').in('lease_id', ids)
      : { data: [] };
    setUnits(u || []); setLeases(l || []); setCharges(c || []);
    setServices(sv || []); setTerms(tm || []);
  }
  useEffect(() => { setUnits(null); setSel(null); load(); }, [propId]);

  if (!units) return <div className="spin">Загрузка…</div>;

  const leaseByUnit = {}; leases.forEach((l) => { leaseByUnit[l.unit_id] = l; });
  const debtByLease = {};
  charges.forEach((c) => {
    if (!c.lease_id) return;
    debtByLease[c.lease_id] = (debtByLease[c.lease_id] || 0) +
      Math.max(Number(c.plan_amount || 0) - Number(c.fact_amount || 0), 0);
  });
  const floors = [...new Set(units.map((u) => String(u.floor)))]
    .sort((a, b) => Number(b) - Number(a));
  const unitClass = (u) => {
    const l = leaseByUnit[u.id];
    if (l) return (debtByLease[l.id] || 0) > 0 ? 'u-debt' : (l.is_subsidized ? 'u-lg' : 'u-ok');
    return u.phase === 'published' ? 'u-pub' : '';
  };

  async function addUnit() {
    setMsg('');
    if (!(Number(nu.area) > 0)) { setMsg('Укажите площадь'); return; }
    const { error } = await sb().from('units').insert({
      property_id: propId, floor: String(nu.floor), area: Number(nu.area),
      rate: Number(nu.rate) || null, unit_type: nu.unit_type, phase: 'vacant',
      vacant_since: new Date().toISOString().slice(0, 10), sort: units.length + 1,
    });
    if (error) { setMsg(error.message); return; }
    setAdding(false); setNu({ floor: '1', area: '', rate: '', unit_type: 'Офис' }); load();
  }

  async function saveUnit(u) {
    const { error } = await sb().from('units').update({
      floor: String(editU.floor || '—'), area: Number(editU.area) || u.area,
      rate: Number(editU.rate) || null, unit_type: editU.unit_type,
    }).eq('id', u.id);
    if (error) { setMsg(error.message); return; }
    setEditU(null); load();
  }

  async function deleteUnit(u) {
    if (!window.confirm('Удалить помещение? Возможно только если по нему не было договоров.')) return;
    const { error } = await sb().from('units').delete().eq('id', u.id);
    if (error) { setMsg('У помещения есть история договоров — удаление невозможно, данные защищены.'); return; }
    setSel(null); load();
  }

  async function saveObject() {
    const num = (x) => Number(String(x).replace(/\s/g, '')) || null;
    const fc = num(objF.floors), fa = num(objF.floorArea);
    const { error } = await sb().from('properties').update({
      name: objF.name.trim() || 'Объект', address: objF.address.trim() || null,
      floors_count: fc, floor_area: fa, wash_base_area: fc && fa ? fc * fa : null,
    }).eq('id', propId);
    if (error) { setMsg(error.message); return; }
    window.location.reload();
  }

  async function setPhase(u, phase) {
    await sb().from('units').update({ phase }).eq('id', u.id);
    setSel(null); load();
  }

  async function settleIn(u) {
    setMsg('');
    try {
      if (!settle.name.trim()) throw new Error('Название арендатора');
      const rent = Number(String(settle.rent).replace(/\s/g, '')) || 0;
      const { data: org, error: e1 } = await sb().from('organizations')
        .insert({ name: settle.name.trim(), kind: 'tenant' }).select().single();
      if (e1) throw e1;
      const { data: lease, error: e2 } = await sb().from('leases').insert({
        unit_id: u.id, tenant_org_id: org.id, monthly_rent: rent,
        is_subsidized: !!settle.subsidized,
        deposit: Number(String(settle.deposit).replace(/\s/g, '')) || 0,
        billing_period: settle.billing, payment_day: Number(settle.payday) || 5,
        payment_scheme: settle.scheme,
        start_date: new Date().toISOString().slice(0, 10),
      }).select().single();
      if (e2) throw e2;
      await sb().from('units').update({ phase: 'leased', vacant_since: null }).eq('id', u.id);
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await sb().from('invites').insert({ lease_id: lease.id, code });
      setSettle({ name: '', rent: '', deposit: '', subsidized: false, billing: 'monthly', payday: '5', scheme: 'postpay' });
      setSel(null); load();
    } catch (e) { setMsg(e.message || String(e)); }
  }

  async function evict(l, u) {
    if (!window.confirm(`Расторгнуть договор с «${l.organizations?.name}»? История и долг сохранятся.`)) return;
    await sb().from('leases').update({ status: 'archived', end_date: new Date().toISOString().slice(0, 10) }).eq('id', l.id);
    await sb().from('units').update({ phase: 'vacant', vacant_since: new Date().toISOString().slice(0, 10) }).eq('id', u.id);
    setSel(null); load();
  }

  async function showInvite(leaseId) {
    const { data } = await sb().from('invites').select('code').eq('lease_id', leaseId).eq('status', 'pending').limit(1);
    let code = data && data[0] && data[0].code;
    if (!code) {
      code = String(Math.floor(100000 + Math.random() * 900000));
      await sb().from('invites').insert({ lease_id: leaseId, code });
    }
    setMsg(`Код приглашения: ${code} — передайте арендатору`);
  }

  // ---- карточка выбранного помещения ----
  if (sel) {
    const u = units.find((x) => x.id === sel);
    const l = leaseByUnit[u.id];
    const debt = l ? (debtByLease[l.id] || 0) : 0;
    const days = u.vacant_since ? Math.max(1, Math.round((Date.now() - new Date(u.vacant_since)) / 86400000)) : null;
    const loss = days && u.rate ? Number(u.rate) * Number(u.area) / 30 * days : 0;
    return (
      <div>
        <button className="back" onClick={() => { setSel(null); setMsg(''); }}>‹ Объект</button>
        {l ? (
          <div>
            <h1 className="pg">{l.organizations?.name} {debt > 0 && <span className="badge bg-rd" style={{ verticalAlign: 3 }}>долг</span>}</h1>
            <p className="sub">Этаж {u.floor} · {fmt(u.area)} м² · {u.unit_type}{l.is_subsidized ? ' · льготно' : ''}</p>
            <div className="krow">
              <div className="kpi"><div className="lbl">Аренда / мес</div><div className="v num">{l.is_subsidized ? '—' : fmtR(l.monthly_rent)}</div></div>
              <div className="kpi"><div className="lbl">Баланс</div>
                <div className={'v num ' + (debt > 0 ? 'rd' : 'gr')}>{debt > 0 ? '−' + fmt(debt) + ' ₽' : '0 ₽'}</div>
                {Number(l.deposit) > 0 && <div className="n">депозит {fmtR(l.deposit)}</div>}</div>
            </div>
            <button className="btn sec sm" onClick={() => showInvite(l.id)}>Код приглашения арендатора</button>
            <div className="card">
              <div className="lbl">Условия соглашения</div>
              <table className="t"><tbody>
                <tr><td>Платежи</td><td className="r">{{ monthly: 'ежемесячно', quarterly: 'поквартально', yearly: 'раз в год' }[l.billing_period] || 'ежемесячно'}</td></tr>
                <tr><td>День оплаты</td><td className="r">до {l.payment_day || 5} числа</td></tr>
                <tr><td>Схема</td><td className="r">{{ postpay: 'постоплата', prepay: 'предоплата', first_last: 'первый + последний' }[l.payment_scheme] || 'постоплата'}</td></tr>
              </tbody></table>
            </div>
            <div className="card">
              <div className="lbl">Услуги по договору</div>
              <p className="sub" style={{ margin: '0 0 6px' }}>«Не применяется» исключает площадь из общего распределения (кейс: автономное отопление).</p>
              {services.map((s2) => {
                const t = terms.find((x) => x.lease_id === l.id && x.service_id === s2.id);
                const mode = t ? t.mode : 'separate';
                return (
                  <div key={s2.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px solid var(--line)' }}>
                    <span style={{ font: "600 12px 'Inter'" }}>{s2.title}</span>
                    <select value={mode} style={{ width: 'auto', padding: '7px 10px', background: 'var(--card2)', border: '1px solid var(--line)', borderRadius: 10, color: 'var(--text)', font: "600 11px 'Inter'" }}
                      onChange={async (e) => {
                        await sb().from('lease_service_terms')
                          .upsert({ lease_id: l.id, service_id: s2.id, mode: e.target.value }, { onConflict: 'lease_id,service_id' });
                        load();
                      }}>
                      <option value="separate">Выставляется отдельно</option>
                      <option value="included">Входит в аренду</option>
                      <option value="excluded">Не применяется</option>
                    </select>
                  </div>
                );
              })}
            </div>
            <div className="card">
              <div className="lbl">Параметры помещения</div>
              {!editU ? (
                <div className="btnrow">
                  <button className="btn sec sm" onClick={() => setEditU({ floor: u.floor, area: u.area, rate: u.rate || '', unit_type: u.unit_type })}>Изменить</button>
                  {!l && <button className="btn sec sm" style={{ color: 'var(--red)' }} onClick={() => deleteUnit(u)}>Удалить</button>}
                </div>
              ) : (
                <div>
                  <div className="grid3">
                    <div className="field"><label>Этаж</label>
                      <input value={editU.floor} onChange={(e) => setEditU({ ...editU, floor: e.target.value })} /></div>
                    <div className="field"><label>Площадь м²</label>
                      <input inputMode="numeric" value={editU.area} onChange={(e) => setEditU({ ...editU, area: e.target.value })} /></div>
                    <div className="field"><label>Ставка ₽/м²</label>
                      <input inputMode="numeric" value={editU.rate} onChange={(e) => setEditU({ ...editU, rate: e.target.value })} /></div>
                  </div>
                  <div className="field"><label>Тип</label>
                    <select value={editU.unit_type} onChange={(e) => setEditU({ ...editU, unit_type: e.target.value })}>
                      {UNIT_TYPES.map((t) => <option key={t}>{t}</option>)}
                      {!UNIT_TYPES.includes(editU.unit_type) && <option>{editU.unit_type}</option>}
                    </select></div>
                  <div className="note">Изменение площади действует на будущие распределения — прошлые начисления сохраняют свою формулу.</div>
                  <div className="btnrow">
                    <button className="btn sm" onClick={() => saveUnit(u)}>Сохранить</button>
                    <button className="btn sec sm" onClick={() => setEditU(null)}>Отмена</button>
                  </div>
                </div>
              )}
            </div>
            <div className="card">
              <div className="lbl">Публикация занятого помещения</div>
              <p className="sub" style={{ margin: '0 0 8px' }}>Интересующиеся увидят помещение заранее и начнут следить — простой после выезда стремится к нулю.</p>
              <button className="btn sec sm" onClick={() => setPhase(u, 'vacating')}>Опубликовать · статус «Освобождается»</button>
              {u.phase === 'vacating' && <div className="ok">Опубликовано как «Освобождается»</div>}
            </div>
            <button className="btn sec sm" onClick={() => evict(l, u)} style={{ color: 'var(--red)' }}>Расторгнуть договор</button>
            {msg && <div className="note">{msg}</div>}
          </div>
        ) : (
          <div>
            <h1 className="pg">{u.unit_type} {fmt(u.area)} м² · этаж {u.floor}
              {u.phase === 'published' && <span className="badge bg-am" style={{ verticalAlign: 3, marginLeft: 6 }}>опубликовано</span>}</h1>
            {days && (
              <div className="idle" style={{ cursor: 'default' }}>
                <div className="r1"><span>Простой {days} дн.</span><span className="loss num">{loss > 0 ? '−' + fmt(loss) + ' ₽' : ''}</span></div>
                <div className="r2">{u.rate ? `ставка ${fmt(u.rate)} ₽/м²` : 'ставка не указана — заполните для деньгометра'}</div>
              </div>
            )}
            {u.phase !== 'published'
              ? <button className="btn sm" onClick={() => setPhase(u, 'published')}>Опубликовать</button>
              : <button className="btn sec sm" onClick={() => setPhase(u, 'vacant')}>Снять с публикации</button>}
            <div className="card">
              <div className="lbl">Параметры помещения</div>
              {!editU ? (
                <div className="btnrow">
                  <button className="btn sec sm" onClick={() => setEditU({ floor: u.floor, area: u.area, rate: u.rate || '', unit_type: u.unit_type })}>Изменить</button>
                  {!l && <button className="btn sec sm" style={{ color: 'var(--red)' }} onClick={() => deleteUnit(u)}>Удалить</button>}
                </div>
              ) : (
                <div>
                  <div className="grid3">
                    <div className="field"><label>Этаж</label>
                      <input value={editU.floor} onChange={(e) => setEditU({ ...editU, floor: e.target.value })} /></div>
                    <div className="field"><label>Площадь м²</label>
                      <input inputMode="numeric" value={editU.area} onChange={(e) => setEditU({ ...editU, area: e.target.value })} /></div>
                    <div className="field"><label>Ставка ₽/м²</label>
                      <input inputMode="numeric" value={editU.rate} onChange={(e) => setEditU({ ...editU, rate: e.target.value })} /></div>
                  </div>
                  <div className="field"><label>Тип</label>
                    <select value={editU.unit_type} onChange={(e) => setEditU({ ...editU, unit_type: e.target.value })}>
                      {UNIT_TYPES.map((t) => <option key={t}>{t}</option>)}
                      {!UNIT_TYPES.includes(editU.unit_type) && <option>{editU.unit_type}</option>}
                    </select></div>
                  <div className="note">Изменение площади действует на будущие распределения — прошлые начисления сохраняют свою формулу.</div>
                  <div className="btnrow">
                    <button className="btn sm" onClick={() => saveUnit(u)}>Сохранить</button>
                    <button className="btn sec sm" onClick={() => setEditU(null)}>Отмена</button>
                  </div>
                </div>
              )}
            </div>
            <div className="card">
              <div className="lbl">Заселить арендатора</div>
              <div className="field"><label>Компания или ФИО</label>
                <input value={settle.name} onChange={(e) => setSettle({ ...settle, name: e.target.value })} /></div>
              <div className="grid2">
                <div className="field"><label>Аренда ₽/мес</label>
                  <input inputMode="numeric" value={settle.rent} onChange={(e) => setSettle({ ...settle, rent: e.target.value })} /></div>
                <div className="field"><label>Депозит ₽</label>
                  <input inputMode="numeric" value={settle.deposit} onChange={(e) => setSettle({ ...settle, deposit: e.target.value })} /></div>
              </div>
              <div className="grid3">
                <div className="field"><label>Платежи</label>
                  <select value={settle.billing} onChange={(e) => setSettle({ ...settle, billing: e.target.value })}>
                    <option value="monthly">Ежемесячно</option>
                    <option value="quarterly">Поквартально</option>
                    <option value="yearly">Раз в год</option>
                  </select></div>
                <div className="field"><label>День оплаты</label>
                  <input inputMode="numeric" value={settle.payday}
                    onChange={(e) => setSettle({ ...settle, payday: e.target.value })} /></div>
                <div className="field"><label>Схема</label>
                  <select value={settle.scheme} onChange={(e) => setSettle({ ...settle, scheme: e.target.value })}>
                    <option value="postpay">Постоплата</option>
                    <option value="prepay">Предоплата</option>
                    <option value="first_last">Первый + последний</option>
                  </select></div>
              </div>
              <label style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, fontWeight: 600 }}>
                <input type="checkbox" checked={settle.subsidized} style={{ width: 'auto' }}
                  onChange={(e) => setSettle({ ...settle, subsidized: e.target.checked })} /> Льготно (без аренды)
              </label>
              {msg && <div className="err">{msg}</div>}
              <button className="btn sm" onClick={() => settleIn(u)}>Заселить</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---- главный экран объекта ----
  return (
    <div>
      <h1 className="pg">Объект</h1>
      <div className="chips" style={{ marginBottom: 8 }}>
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
        <span className="chip" onClick={() => {
          const p = properties.find((x) => x.id === propId);
          setObjF({ name: p?.name || '', address: p?.address || '', floors: p?.floors_count || '', floorArea: p?.floor_area || '' });
          setObjEdit(!objEdit);
        }}>⚙</span>
      </div>
      {objEdit && objF && (
        <div className="card">
          <div className="lbl">Параметры объекта</div>
          <div className="field"><label>Название</label>
            <input value={objF.name} onChange={(e) => setObjF({ ...objF, name: e.target.value })} /></div>
          <div className="field"><label>Адрес</label>
            <input value={objF.address} onChange={(e) => setObjF({ ...objF, address: e.target.value })} /></div>
          <div className="grid2">
            <div className="field"><label>Этажей</label>
              <input inputMode="numeric" value={objF.floors} onChange={(e) => setObjF({ ...objF, floors: e.target.value })} /></div>
            <div className="field"><label>Площадь этажа, м²</label>
              <input inputMode="numeric" value={objF.floorArea} onChange={(e) => setObjF({ ...objF, floorArea: e.target.value })} /></div>
          </div>
          <div className="btnrow">
            <button className="btn sm" onClick={saveObject}>Сохранить</button>
            <button className="btn sec sm" onClick={() => setObjEdit(false)}>Отмена</button>
          </div>
        </div>
      )}
      {msg && !sel && <div className="note">{msg}</div>}
      <div className="chips">
        <span className={'chip' + (view === 'chess' ? ' on' : '')} onClick={() => setView('chess')}>Шахматка</span>
        <span className={'chip' + (view === 'list' ? ' on' : '')} onClick={() => setView('list')}>Список</span>
      </div>

      {view === 'chess' ? (
        <div>
          <p className="sub"><span className="dot dg"></span>Сдано <span className="dot dr" style={{ marginLeft: 8 }}></span>Долг <span className="dot dy" style={{ marginLeft: 8 }}></span>Опубликовано <span className="dot dgr" style={{ marginLeft: 8 }}></span>Льготно</p>
          {floors.map((f) => (
            <div key={f}>
              <div className="fl">ЭТАЖ {f}</div>
              <div className="units">
                {units.filter((x) => String(x.floor) === f).map((u) => {
                  const l = leaseByUnit[u.id];
                  return (
                    <div key={u.id} className={'unit ' + unitClass(u)} style={{ flex: Math.max(Number(u.area) || 1, 1) }}
                      onClick={() => setSel(u.id)}>
                      <b>{l ? l.organizations?.name : (u.phase === 'published' ? 'Опубликовано' : 'Свободно')}</b>
                      <span className="a">{fmt(u.area)} м²{l && !l.is_subsidized ? ` · ${fmt(l.monthly_rent)} ₽` : l?.is_subsidized ? ' · льготно' : ''}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div>
          {units.map((u) => {
            const l = leaseByUnit[u.id];
            const debt = l ? (debtByLease[l.id] || 0) : 0;
            return (
              <div className="row" key={u.id} onClick={() => setSel(u.id)}>
                <div>
                  <div className="nm">
                    <span className={'dot ' + (l ? (debt > 0 ? 'dr' : (l.is_subsidized ? 'dgr' : 'dg')) : 'dy')}></span>
                    {l ? l.organizations?.name : 'Свободно'}
                  </div>
                  <div className="meta">этаж {u.floor} · {fmt(u.area)} м² · {u.unit_type}</div>
                </div>
                <div className="amt num">
                  {l ? (l.is_subsidized ? '—' : fmtR(l.monthly_rent)) : ''}
                  <div className="meta">
                    {l
                      ? (debt > 0 ? <span className="badge bg-rd">долг {fmt(debt)}</span> : <span className="badge bg-gr">ок</span>)
                      : <span className="badge bg-am">{u.phase === 'published' ? 'опубликовано' : 'свободно'}</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {adding ? (
        <div className="card">
          <div className="grid3">
            <div className="field"><label>Этаж</label><input value={nu.floor} onChange={(e) => setNu({ ...nu, floor: e.target.value })} /></div>
            <div className="field"><label>Площадь м²</label><input inputMode="numeric" value={nu.area} onChange={(e) => setNu({ ...nu, area: e.target.value })} /></div>
            <div className="field"><label>Ставка ₽/м²</label><input inputMode="numeric" value={nu.rate} onChange={(e) => setNu({ ...nu, rate: e.target.value })} /></div>
          </div>
          <div className="field"><label>Тип</label>
            <select value={nu.unit_type} onChange={(e) => setNu({ ...nu, unit_type: e.target.value })}>
              {UNIT_TYPES.map((t) => <option key={t}>{t}</option>)}
            </select></div>
          {msg && <div className="err">{msg}</div>}
          <div className="btnrow">
            <button className="btn sm" onClick={addUnit}>Добавить</button>
            <button className="btn sec sm" onClick={() => setAdding(false)}>Отмена</button>
          </div>
        </div>
      ) : (
        <button className="btn sec sm" onClick={() => setAdding(true)}>+ Помещение</button>
      )}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <ObjectView {...ctx} />}</AppShell>;
}
