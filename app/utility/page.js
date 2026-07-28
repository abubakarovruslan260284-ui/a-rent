'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR, monthKey, monthLabel, shiftMonth } from '@/lib/format';

const TYPES = [
  { key: 'heat', title: 'Отопление (газ)', base: 'tenants' },
  { key: 'wash', title: 'Мойка здания', base: 'building' },
  { key: 'power', title: 'Электричество', base: 'tenants' },
  { key: 'clean', title: 'Уборка', base: 'tenants' },
];

function Utility({ properties }) {
  const [propId, setPropId] = useState(properties[0]?.id || null);
  const [period, setPeriod] = useState(monthKey(new Date()));
  const [typeKey, setTypeKey] = useState('heat');
  const [sum, setSum] = useState('');
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState('');

  const prop = properties.find((p) => p.id === propId);
  const type = TYPES.find((t) => t.key === typeKey);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: leases } = await sb().from('leases')
        .select('id, is_subsidized, units:unit_id(area, floor, property_id), organizations:tenant_org_id(name)')
        .eq('status', 'active');
      if (!alive) return;
      setRows((leases || []).filter((l) => l.units && l.units.property_id === propId));
    })();
    return () => { alive = false; };
  }, [propId]);

  if (!rows) return <div className="spin">Загрузка…</div>;

  const amount = Number(String(sum).replace(/[^\d]/g, '')) || 0;
  const tenantsArea = rows.reduce((s, l) => s + Number(l.units.area || 0), 0);
  const baseArea = type.base === 'building' && prop?.wash_base_area
    ? Number(prop.wash_base_area) : tenantsArea;
  const rest = Math.max(baseArea - tenantsArea, 0);

  const calc = rows.map((l) => {
    const share = baseArea > 0 ? Number(l.units.area) / baseArea : 0;
    return { lease: l, share, pay: amount * share };
  });

  async function issue() {
    setMsg('');
    if (!amount) { setMsg('Введите сумму'); return; }
    const inserts = calc.filter((c) => c.pay > 0).map((c) => ({
      property_id: propId, lease_id: c.lease.id, period,
      kind: 'utility', title: type.title,
      plan_amount: Math.round(c.pay),
      comment: `${fmt(c.lease.units.area)} м² из ${fmt(baseArea)} м² (${(c.share * 100).toFixed(2)}%) от ${fmt(amount)} ₽`,
    }));
    const { error } = await sb().from('charges').insert(inserts);
    setMsg(error ? error.message : `✅ Выставлено ${inserts.length} начислений «${type.title}» за ${monthLabel(period).toLowerCase()}. Они видны в «Финансах».`);
  }

  return (
    <div>
      <h1 className="pg">Коммуналка — распределение</h1>
      <div className="chips">
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
      </div>

      <div className="row" style={{ cursor: 'default' }}>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, -1))}>←</button>
        <b>{monthLabel(period)}</b>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, 1))}>→</button>
      </div>

      <div className="grid2">
        <div className="field"><label>Тип расхода</label>
          <select value={typeKey} onChange={(e) => setTypeKey(e.target.value)}>
            {TYPES.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}
          </select></div>
        <div className="field"><label>Сумма по счёту, ₽</label>
          <input inputMode="numeric" value={sum} onChange={(e) => setSum(e.target.value)} placeholder="58 000" /></div>
      </div>

      <div className="note">
        База: {type.base === 'building'
          ? `всё здание ${fmt(baseArea)} м² — остаток ${fmt(rest)} м² оплачивает собственник`
          : `площади арендаторов ${fmt(baseArea)} м²`}.
        Формула: (площадь / база) × сумма.
      </div>

      <div className="card" style={{ padding: '8px 10px' }}>
        <table className="t">
          <thead><tr><th>Арендатор</th><th className="r">м²</th><th className="r">Доля</th><th className="r">₽</th></tr></thead>
          <tbody>
            {calc.map((c) => (
              <tr key={c.lease.id}>
                <td>{c.lease.organizations?.name}</td>
                <td className="r">{fmt(c.lease.units.area)}</td>
                <td className="r">{(c.share * 100).toFixed(2)}%</td>
                <td className="r" style={{ color: 'var(--accent)' }}>{fmt(c.pay)}</td>
              </tr>
            ))}
            {rest > 0 && (
              <tr>
                <td style={{ color: 'var(--dim)' }}>Остаток → собственник</td>
                <td className="r">{fmt(rest)}</td>
                <td className="r">{baseArea ? (rest / baseArea * 100).toFixed(2) : 0}%</td>
                <td className="r" style={{ color: 'var(--dim)' }}>{fmt(amount * rest / (baseArea || 1))}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <button className="btn" onClick={issue} disabled={!amount || rows.length === 0}>
        Выставить всем арендаторам
      </button>
      {msg && <div className="ok">{msg}</div>}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <Utility {...ctx} />}</AppShell>;
}
