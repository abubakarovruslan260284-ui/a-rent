'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmtR, fmt, monthKey, monthLabel, shiftMonth } from '@/lib/format';

function Dash({ properties }) {
  const [period, setPeriod] = useState(monthKey(new Date()));
  const [propId, setPropId] = useState('all');
  const [data, setData] = useState(null);

  const propIds = properties.map((p) => p.id);
  const activeIds = propId === 'all' ? propIds : [propId];

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: charges }, { data: expenses }, { data: units }, { data: allCharges }] = await Promise.all([
        sb().from('charges').select('property_id, plan_amount, fact_amount, kind').eq('period', period).in('property_id', propIds),
        sb().from('expenses').select('property_id, plan_amount, fact_amount').eq('period', period).in('property_id', propIds),
        sb().from('units').select('id, property_id, area, phase'),
        sb().from('charges').select('property_id, lease_id, plan_amount, fact_amount').in('property_id', propIds),
      ]);
      if (!alive) return;
      setData({ charges: charges || [], expenses: expenses || [], units: units || [], allCharges: allCharges || [] });
    })();
    return () => { alive = false; };
  }, [period, propIds.join(',')]);

  if (!data) return <div className="spin">Считаем…</div>;

  const inScope = (r) => activeIds.includes(r.property_id);
  const plan = data.charges.filter(inScope).reduce((s, c) => s + Number(c.plan_amount || 0), 0);
  const fact = data.charges.filter(inScope).reduce((s, c) => s + Number(c.fact_amount || 0), 0);
  const exp = data.expenses.filter(inScope).reduce((s, e) => s + Number(e.fact_amount ?? e.plan_amount ?? 0), 0);
  const debtAll = data.allCharges.filter(inScope)
    .reduce((s, c) => s + Math.max(Number(c.plan_amount || 0) - Number(c.fact_amount || 0), 0), 0);
  const unitsIn = data.units.filter(inScope);
  const totalArea = unitsIn.reduce((s, u) => s + Number(u.area || 0), 0);
  const leasedArea = unitsIn.filter((u) => u.phase === 'leased').reduce((s, u) => s + Number(u.area || 0), 0);

  return (
    <div>
      <div className="chips">
        <span className={'chip' + (propId === 'all' ? ' on' : '')} onClick={() => setPropId('all')}>Все объекты</span>
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
      </div>

      <div className="row" style={{ cursor: 'default' }}>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, -1))}>←</button>
        <b>{monthLabel(period)}</b>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, 1))}>→</button>
      </div>

      <div className="kpi">
        <div className="card"><div className="l">Начислено (план)</div><div className="v">{fmtR(plan)}</div></div>
        <div className="card"><div className="l">Собрано (факт)</div><div className="v am">{fmtR(fact)}</div>
          <div className="n">{plan > 0 ? Math.round(fact / plan * 100) + '% плана' : '—'}</div></div>
        <div className="card"><div className="l">Долг (всего)</div><div className="v rd">{fmtR(debtAll)}</div>
          <div className="n">по всем месяцам</div></div>
        <div className="card"><div className="l">Результат месяца</div>
          <div className="v gr">{fmtR(fact - exp)}</div><div className="n">расходы {fmtR(exp)}</div></div>
      </div>

      <div className="card">
        <div className="l">Заполняемость</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, margin: '6px 0 4px' }}>
          <span>Сдано</span>
          <span className="mono">{fmt(leasedArea)} / {fmt(totalArea)} м²</span>
        </div>
        <div style={{ height: 8, background: 'var(--surface2)', borderRadius: 4 }}>
          <div style={{
            height: '100%', borderRadius: 4, background: 'var(--green)',
            width: (totalArea > 0 ? Math.round(leasedArea / totalArea * 100) : 0) + '%',
          }} />
        </div>
      </div>

      {plan === 0 && (
        <div className="note">
          За {monthLabel(period).toLowerCase()} начислений нет. Зайдите в «Финансы» и нажмите
          «Сформировать начисления» — строки создадутся из активных договоров.
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <Dash {...ctx} />}</AppShell>;
}
