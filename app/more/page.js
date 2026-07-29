'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt } from '@/lib/format';

const METHODS = [
  ['tenants_area', 'По площади арендаторов'],
  ['building_area', 'По зданию · остаток собственнику'],
  ['meter', 'По счётчику × тариф'],
  ['fixed', 'Фикс с арендатора'],
  ['equal', 'Поровну'],
];
const MLABEL = Object.fromEntries(METHODS);

function More({ properties }) {
  const [propId, setPropId] = useState(properties[0]?.id || null);
  const [services, setServices] = useState(null);
  const [ns, setNs] = useState({ title: '', method: 'tenants_area', tariff: '', fixed_amount: '' });
  const [msg, setMsg] = useState('');

  async function load() {
    const { data } = await sb().from('services').select('*')
      .eq('property_id', propId).eq('archived', false).order('created_at');
    setServices(data || []);
  }
  useEffect(() => { setServices(null); load(); }, [propId]);

  async function addService() {
    setMsg('');
    if (!ns.title.trim()) { setMsg('Укажите название'); return; }
    const { error } = await sb().from('services').insert({
      property_id: propId, title: ns.title.trim(), method: ns.method,
      tariff: Number(ns.tariff) || null,
      fixed_amount: Number(String(ns.fixed_amount).replace(/\s/g, '')) || null,
    });
    if (error) { setMsg(error.message); return; }
    setNs({ title: '', method: 'tenants_area', tariff: '', fixed_amount: '' });
    load();
  }

  async function delService(s) {
    if (!window.confirm(`Убрать услугу «${s.title}» в архив? История начислений сохранится.`)) return;
    await sb().from('services').update({ archived: true }).eq('id', s.id);
    load();
  }

  return (
    <div>
      <h1 className="pg">Ещё</h1>
      <div className="chips">
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
      </div>

      <div className="card">
        <div className="lbl">Коммуналка и услуги · справочник</div>
        <p className="sub" style={{ margin: '0 0 6px' }}>Настраивается один раз — дальше работает в «Месяце».</p>
        {!services ? <div className="spin">Загрузка…</div> : (
          <table className="t">
            <tbody>
              {services.map((s) => (
                <tr key={s.id}>
                  <td>{s.title}</td>
                  <td className="r" style={{ color: 'var(--dim)' }}>
                    {MLABEL[s.method]}
                    {s.method === 'meter' && s.tariff ? ` · ${s.tariff} ₽` : ''}
                    {s.method === 'fixed' && s.fixed_amount ? ` · ${fmt(s.fixed_amount)} ₽` : ''}
                  </td>
                  <td className="r" style={{ width: 30 }}>
                    <a href="#" style={{ color: 'var(--faint)' }} onClick={(e) => { e.preventDefault(); delService(s); }}>✕</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="grid2" style={{ marginTop: 10 }}>
          <div className="field"><label>Название</label>
            <input value={ns.title} placeholder="Электричество" onChange={(e) => setNs({ ...ns, title: e.target.value })} /></div>
          <div className="field"><label>Метод</label>
            <select value={ns.method} onChange={(e) => setNs({ ...ns, method: e.target.value })}>
              {METHODS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select></div>
        </div>
        {ns.method === 'meter' && (
          <div className="field"><label>Тариф ₽ за единицу</label>
            <input inputMode="decimal" value={ns.tariff} onChange={(e) => setNs({ ...ns, tariff: e.target.value })} /></div>
        )}
        {ns.method === 'fixed' && (
          <div className="field"><label>Сумма с арендатора ₽/мес</label>
            <input inputMode="numeric" value={ns.fixed_amount} onChange={(e) => setNs({ ...ns, fixed_amount: e.target.value })} /></div>
        )}
        {msg && <div className="err">{msg}</div>}
        <button className="btn sec sm" onClick={addService}>+ Услуга</button>
      </div>

      <div className="card">
        <div className="lbl">Скоро здесь</div>
        <p className="sub" style={{ margin: 0 }}>
          Уведомления и лестница напоминаний · приглашения арендаторов в приложение ·
          сотрудники и роли · документы. Это этап 2 — после запуска ядра.
        </p>
      </div>
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <More {...ctx} />}</AppShell>;
}
