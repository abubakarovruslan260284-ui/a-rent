'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR, monthKey, monthLabel } from '@/lib/format';

function Today({ properties }) {
  const propIds = properties.map((p) => p.id);
  const [d, setD] = useState(null);
  const period = monthKey(new Date());

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data: charges }, { data: leases }, { data: units }] = await Promise.all([
        sb().from('charges')
          .select('lease_id, property_id, period, plan_amount, fact_amount, kind')
          .in('property_id', propIds),
        sb().from('leases')
          .select('id, monthly_rent, status, organizations:tenant_org_id(name), units:unit_id(property_id)')
          .in('status', ['active', 'ending', 'archived']),
        sb().from('units').select('id, property_id, area, rate, phase, floor, vacant_since').in('property_id', propIds),
      ]);
      if (!alive) return;
      setD({ charges: charges || [], leases: leases || [], units: units || [] });
    })();
    return () => { alive = false; };
  }, []);

  if (!d) return <div className="spin">Считаем…</div>;

  // Долг по арендаторам (все периоды)
  const byLease = {};
  d.charges.forEach((c) => {
    if (!c.lease_id) return;
    byLease[c.lease_id] = (byLease[c.lease_id] || 0) +
      Math.max(Number(c.plan_amount || 0) - Number(c.fact_amount || 0), 0);
  });
  const debtors = d.leases
    .map((l) => ({
      name: (l.organizations?.name || '—') + (l.status === 'archived' ? ' · выехал' : ''),
      debt: byLease[l.id] || 0,
    }))
    .filter((x) => x.debt > 0)
    .sort((a, b) => b.debt - a.debt);
  const totalDebt = debtors.reduce((s, x) => s + x.debt, 0);

  // Простой: вакантные/опубликованные помещения
  const vacant = d.units.filter((u) => u.phase === 'vacant' || u.phase === 'published');
  const idle = vacant.map((u) => {
    const days = u.vacant_since ? Math.max(1, Math.round((Date.now() - new Date(u.vacant_since)) / 86400000)) : null;
    const monthly = Number(u.rate || 0) * Number(u.area || 0);
    return { u, days, loss: days && monthly ? monthly / 30 * days : 0 };
  });
  const idleLoss = idle.reduce((s, x) => s + x.loss, 0);
  const idleArea = vacant.reduce((s, x) => s + Number(x.area || 0), 0);

  // Текущий месяц
  const cur = d.charges.filter((c) => c.period === period);
  const plan = cur.reduce((s, c) => s + Number(c.plan_amount || 0), 0);
  const fact = cur.reduce((s, c) => s + Number(c.fact_amount || 0), 0);
  const unpaid = cur.filter((c) => Number(c.fact_amount || 0) < Number(c.plan_amount || 0));

  return (
    <div>
      <div className={'hero' + (totalDebt === 0 ? ' ok' : '')}>
        <div className="lbl">Вам должны</div>
        <div className="big num">{totalDebt === 0 ? 'Все оплатили' : <>{fmt(totalDebt)}<small>₽</small></>}</div>
        {debtors.length > 0 && (
          <div className="hchips">
            {debtors.slice(0, 3).map((x, i) => (
              <span key={i} className={'hchip' + (i === 0 ? ' hot' : '')}>{x.name} · <b>{fmt(x.debt)} ₽</b></span>
            ))}
          </div>
        )}
      </div>

      {vacant.length > 0 && (
        <Link href="/property" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div className="idle">
            <div className="r1">
              <span>Пустует {fmt(idleArea)} м² · {vacant.length} пом.</span>
              <span className="loss num">{idleLoss > 0 ? '−' + fmt(idleLoss) + ' ₽' : ''}</span>
            </div>
            <div className="r2">открыть шахматку — опубликовать, люди начнут следить</div>
          </div>
        </Link>
      )}

      <div className="seclbl">Требует внимания</div>
      {unpaid.length === 0 && plan > 0 && <div className="note">Все начисления {monthLabel(period).toLowerCase()} оплачены 🎉</div>}
      {plan === 0 && <div className="note">За {monthLabel(period).toLowerCase()} начислений нет — откройте «Месяц» и нажмите «Сформировать».</div>}
      {unpaid.slice(0, 5).map((c, i) => {
        const lease = d.leases.find((l) => l.id === c.lease_id);
        return (
          <Link key={i} href="/month" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="att">
              <div className="ico r"><svg className="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v4m0 4h.01"/></svg></div>
              <div><b>{lease?.organizations?.name || c.kind}</b>
                <div className="sm">не оплачено {fmtR(Number(c.plan_amount) - Number(c.fact_amount || 0))} за {monthLabel(c.period).toLowerCase()}</div></div>
            </div>
          </Link>
        );
      })}

      <div className="krow">
        <div className="kpi"><div className="lbl">Собрано · {monthLabel(period).split(' ')[0].toLowerCase()}</div>
          <div className="v am num">{fmtR(fact)}</div>
          <div className="n">{plan > 0 ? Math.round(fact / plan * 100) + '% плана' : 'план не сформирован'}</div></div>
        <div className="kpi"><div className="lbl">План месяца</div>
          <div className="v num">{fmtR(plan)}</div>
          <div className="n">{properties.length} объект(а)</div></div>
      </div>
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <Today {...ctx} />}</AppShell>;
}
