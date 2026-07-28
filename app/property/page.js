'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR } from '@/lib/format';

const UNIT_TYPES = ['Офис', 'Склад', 'Ресторан', 'Магазин', 'Медицина', 'Образование', 'Спорт', 'Производство', 'Другое'];
const PHASES = { vacant: ['Свободно', 'bg-am'], published: ['Опубликовано', 'bg-am'], negotiation: ['Переговоры', 'bg-am'], leased: ['Сдано', 'bg-gr'], vacating: ['Освобождается', 'bg-rd'] };

function PropertyView({ properties }) {
  const [propId, setPropId] = useState(properties[0]?.id || null);
  const [units, setUnits] = useState(null);
  const [leases, setLeases] = useState([]);
  const [adding, setAdding] = useState(false);
  const [nu, setNu] = useState({ floor: '1', area: '', unit_type: 'Офис' });
  const [err, setErr] = useState('');

  async function load() {
    if (!propId) return;
    const [{ data: u }, { data: l }] = await Promise.all([
      sb().from('units').select('*').eq('property_id', propId).order('sort'),
      sb().from('leases').select('id, unit_id, monthly_rent, is_subsidized, status, organizations:tenant_org_id(name)').eq('status', 'active'),
    ]);
    setUnits(u || []);
    setLeases(l || []);
  }
  useEffect(() => { setUnits(null); load(); }, [propId]);

  async function addUnit() {
    setErr('');
    if (!(Number(nu.area) > 0)) { setErr('Укажите площадь'); return; }
    const { error } = await sb().from('units').insert({
      property_id: propId, floor: String(nu.floor), area: Number(nu.area),
      unit_type: nu.unit_type, phase: 'vacant', sort: (units?.length || 0) + 1,
    });
    if (error) { setErr(error.message); return; }
    setAdding(false); setNu({ floor: '1', area: '', unit_type: 'Офис' });
    load();
  }

  async function setPhase(u, phase) {
    await sb().from('units').update({ phase }).eq('id', u.id);
    load();
  }

  if (!units) return <div className="spin">Загрузка…</div>;

  const leaseByUnit = {};
  leases.forEach((l) => { leaseByUnit[l.unit_id] = l; });
  const floors = [...new Set(units.map((u) => u.floor))].sort((a, b) => Number(b) - Number(a));

  return (
    <div>
      <div className="chips">
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
      </div>

      {floors.map((f) => (
        <div key={f}>
          <p className="sub mono" style={{ margin: '10px 0 6px' }}>ЭТАЖ {f}</p>
          {units.filter((u) => u.floor === f).map((u) => {
            const l = leaseByUnit[u.id];
            const [phaseLabel, phaseClass] = PHASES[u.phase] || PHASES.vacant;
            return (
              <div className="row" key={u.id} style={{ cursor: 'default' }}>
                <div>
                  <div className="nm">{l ? l.organizations?.name : (u.unit_type || 'Помещение')}</div>
                  <div className="meta">{fmt(u.area)} м² · {u.unit_type}{l && l.is_subsidized ? ' · льготно' : ''}</div>
                </div>
                <div className="amt">
                  {l ? fmtR(l.monthly_rent) : ''}
                  <div className="meta"><span className={'badge ' + phaseClass}>{phaseLabel}</span></div>
                  {!l && u.phase !== 'leased' && (
                    <div className="meta" style={{ marginTop: 4 }}>
                      {u.phase === 'vacant'
                        ? <a href="#" style={{ color: 'var(--accent)' }} onClick={(e) => { e.preventDefault(); setPhase(u, 'published'); }}>опубликовать</a>
                        : <a href="#" style={{ color: 'var(--dim)' }} onClick={(e) => { e.preventDefault(); setPhase(u, 'vacant'); }}>снять с публикации</a>}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {adding ? (
        <div className="card">
          <div className="grid3">
            <div className="field"><label>Этаж</label>
              <input value={nu.floor} onChange={(e) => setNu({ ...nu, floor: e.target.value })} /></div>
            <div className="field"><label>Площадь м²</label>
              <input inputMode="numeric" value={nu.area} onChange={(e) => setNu({ ...nu, area: e.target.value })} /></div>
            <div className="field"><label>Тип</label>
              <select value={nu.unit_type} onChange={(e) => setNu({ ...nu, unit_type: e.target.value })}>
                {UNIT_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select></div>
          </div>
          {err && <div className="err">{err}</div>}
          <div className="btnrow">
            <button className="btn sm" onClick={addUnit}>Добавить</button>
            <button className="btn sec sm" onClick={() => setAdding(false)}>Отмена</button>
          </div>
        </div>
      ) : (
        <button className="btn sec sm" onClick={() => setAdding(true)}>+ Добавить помещение</button>
      )}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <PropertyView {...ctx} />}</AppShell>;
}
