'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR, monthKey, monthLabel, shiftMonth } from '@/lib/format';

const METHODS = {
  tenants_area: 'по площади арендаторов',
  building_area: 'по зданию · остаток собственнику',
  meter: 'по счётчику × тариф',
  fixed: 'фикс с арендатора',
  equal: 'поровну',
};

function MonthView({ properties, org }) {
  const [propId, setPropId] = useState(properties[0]?.id || null);
  const [period, setPeriod] = useState(monthKey(new Date()));
  const [d, setD] = useState(null);
  const [utilOpen, setUtilOpen] = useState(false);
  const [svcId, setSvcId] = useState(null);
  const [svcSum, setSvcSum] = useState('');
  const [newExp, setNewExp] = useState({ title: '', amount: '', shared: false });
  const [msg, setMsg] = useState('');
  const prop = properties.find((p) => p.id === propId);

  async function load() {
    const [{ data: ch }, { data: ex }, { data: ls }, { data: sv }, { data: lk }] = await Promise.all([
      sb().from('charges')
        .select('id, lease_id, period, kind, title, plan_amount, fact_amount, comment, leases:lease_id(organizations:tenant_org_id(name))')
        .eq('property_id', propId).eq('period', period).order('created_at'),
      sb().from('expenses').select('*').eq('period', period)
        .or(`property_id.eq.${propId},org_id.eq.${org.id}`),
      sb().from('leases')
        .select('id, monthly_rent, is_subsidized, billing_period, start_date, units:unit_id(property_id, area), organizations:tenant_org_id(name)')
        .eq('status', 'active'),
      sb().from('services').select('*').eq('property_id', propId).eq('archived', false).order('created_at'),
      sb().from('month_locks').select('id').eq('property_id', propId).eq('period', period),
    ]);
    let services = sv || [];
    if (services.length === 0) {
      const { data: created } = await sb().from('services').insert([
        { property_id: propId, title: 'Отопление', method: 'tenants_area' },
        { property_id: propId, title: 'Мойка здания', method: 'building_area' },
      ]).select();
      services = created || [];
    }
    const myLeases = (ls || []).filter((l) => l.units && l.units.property_id === propId);
    const ids = myLeases.map((l) => l.id);
    const { data: tm } = ids.length
      ? await sb().from('lease_service_terms').select('lease_id,service_id,mode').in('lease_id', ids)
      : { data: [] };
    setD({
      charges: ch || [], expenses: (ex || []).filter((e) => e.property_id === propId || e.org_id),
      leases: myLeases, terms: tm || [],
      services, locked: (lk || []).length > 0,
    });
  }
  useEffect(() => { setD(null); setMsg(''); setUtilOpen(false); load(); }, [propId, period]);

  if (!d) return <div className="spin">Загрузка…</div>;

  const rent = d.charges.filter((c) => c.kind === 'rent');
  const util = d.charges.filter((c) => c.kind !== 'rent');
  const plan = d.charges.reduce((s, c) => s + Number(c.plan_amount || 0), 0);
  const fact = d.charges.reduce((s, c) => s + Number(c.fact_amount || 0), 0);
  const expTotal = d.expenses.reduce((s, e) => s + Number(e.fact_amount ?? e.plan_amount ?? 0), 0);

  async function generate() {
    setMsg('');
    const done = new Set(rent.map((c) => c.lease_id));
    const m = new Date(period).getMonth(); // 0..11
    const rows = d.leases.filter((l) => {
      if (l.is_subsidized || done.has(l.id)) return false;
      if (l.billing_period === 'quarterly') return m % 3 === 0;           // янв/апр/июл/окт
      if (l.billing_period === 'yearly')
        return m === new Date(l.start_date || period).getMonth();          // месяц начала договора
      return true;                                                         // ежемесячно
    }).map((l) => ({
      property_id: propId, lease_id: l.id, period, kind: 'rent',
      title: l.billing_period === 'quarterly' ? 'Аренда · квартал'
           : l.billing_period === 'yearly' ? 'Аренда · год' : 'Аренда',
      plan_amount: Number(l.monthly_rent || 0) *
        (l.billing_period === 'quarterly' ? 3 : l.billing_period === 'yearly' ? 12 : 1),
    }));
    if (!rows.length) { setMsg('Начисления уже сформированы.'); return; }
    const { error } = await sb().from('charges').insert(rows);
    setMsg(error ? error.message : `Создано: ${rows.length}`); load();
  }

  async function saveFact(c, val, comment) {
    const f = val === '' ? null : Number(String(val).replace(/\s/g, ''));
    await sb().from('charges').update({ fact_amount: f, comment: comment ?? c.comment }).eq('id', c.id);
    load();
  }

  // распределение услуги
  const svc = d.services.find((s) => s.id === svcId) || d.services[0];
  const amount = Number(String(svcSum).replace(/[^\d]/g, '')) || 0;
  const modeOf = (l) => {
    if (!svc) return 'separate';
    const t = (d.terms || []).find((x) => x.lease_id === l.id && x.service_id === svc.id);
    return t ? t.mode : 'separate';
  };
  const participants = d.leases.filter((l) => modeOf(l) === 'separate');
  const tenantsArea = participants.reduce((s, l) => s + Number(l.units.area || 0), 0);
  const baseArea = svc && svc.method === 'building_area' && prop?.wash_base_area
    ? Number(prop.wash_base_area) : tenantsArea;
  const calc = !svc ? [] : participants.map((l) => {
    let pay = 0, note = '';
    if (svc.method === 'fixed') { pay = Number(svc.fixed_amount || 0); note = 'фикс'; }
    else if (svc.method === 'equal') { pay = amount / (participants.length || 1); note = 'поровну'; }
    else {
      const share = baseArea > 0 ? Number(l.units.area) / baseArea : 0;
      pay = amount * share;
      note = `${fmt(l.units.area)} из ${fmt(baseArea)} м² (${(share * 100).toFixed(2)}%)`;
    }
    return { l, pay, note };
  });

  async function issueUtil() {
    setMsg('');
    if (!svc) return;
    if (svc.method !== 'fixed' && !amount) { setMsg('Введите сумму счёта'); return; }
    const rows = calc.filter((c) => c.pay > 0).map((c) => ({
      property_id: propId, lease_id: c.l.id, period, kind: 'utility', title: svc.title,
      plan_amount: Math.round(c.pay), comment: `${c.note} от ${fmt(amount || c.pay)} ₽`,
    }));
    const { error } = await sb().from('charges').insert(rows);
    let extra = '';
    if (!error && svc.method === 'building_area' && svc.vacant_to_expense !== false) {
      const rest = Math.max(baseArea - tenantsArea, 0);
      const restPay = baseArea > 0 ? Math.round(amount * rest / baseArea) : 0;
      if (restPay > 0) {
        await sb().from('expenses').insert({
          property_id: propId, period, title: `${svc.title} · пустующие площади`,
          plan_amount: restPay, fact_amount: restPay,
          comment: `${fmt(rest)} м² из ${fmt(baseArea)} м² — доля собственника`,
        });
        extra = ` + ${fmt(restPay)} ₽ за пустующие — в расходы`;
      }
    }
    setMsg(error ? error.message : `«${svc.title}»: выставлено ${rows.length} начислений${extra}`);
    setUtilOpen(false); load();
  }

  async function addExpense() {
    if (!newExp.title.trim() || !newExp.amount) return;
    const v = Number(String(newExp.amount).replace(/\s/g, '')) || 0;
    await sb().from('expenses').insert(
      newExp.shared
        ? { org_id: org.id, period, title: newExp.title.trim(), plan_amount: v, fact_amount: v }
        : { property_id: propId, period, title: newExp.title.trim(), plan_amount: v, fact_amount: v });
    setNewExp({ title: '', amount: '', shared: false }); load();
  }

  async function closeMonth() {
    const debts = rent.filter((c) => Number(c.fact_amount || 0) < Number(c.plan_amount || 0));
    const warn = debts.length
      ? `\n${debts.length} неоплаченных начислений уйдут в долг (${fmtR(debts.reduce((s, c) => s + Number(c.plan_amount) - Number(c.fact_amount || 0), 0))}).`
      : '';
    if (!window.confirm(`Закрыть ${monthLabel(period).toLowerCase()}? Правки будут заблокированы.${warn}`)) return;
    const { error } = await sb().from('month_locks').insert({ property_id: propId, period });
    setMsg(error ? error.message : ''); load();
  }

  function exportCsv() {
    const lines = [['Тип', 'Кто/что', 'План', 'Факт', 'Комментарий']];
    d.charges.forEach((c) => lines.push(['Доход · ' + (c.title || c.kind),
      c.leases?.organizations?.name || '', c.plan_amount, c.fact_amount ?? '', c.comment || '']));
    d.expenses.forEach((e) => lines.push(['Расход', e.title, e.plan_amount, e.fact_amount ?? '', e.comment || '']));
    lines.push(['ИТОГО', '', plan, fact, 'результат ' + (fact - expTotal)]);
    const csv = '﻿' + lines.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `${prop?.name || 'объект'} · ${monthLabel(period)}.csv`;
    a.click();
  }

  const chargeRow = (c) => (
    <div className="card" key={c.id} style={{ padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
        <div>
          <div style={{ font: "700 12.5px 'Inter'" }}>{c.leases?.organizations?.name || '—'}</div>
          <div style={{ fontSize: 10.5, color: 'var(--dim)', marginTop: 2 }}>
            {c.title || 'Аренда'} · план {fmtR(c.plan_amount)}
          </div>
        </div>
        <div style={{ textAlign: 'right', display: 'flex', gap: 6, alignItems: 'center', flexDirection: 'column' }}>
          {d.locked ? (
            <span className="num" style={{ font: "800 13px 'Inter'" }}>{fmtR(c.fact_amount)}</span>
          ) : Number(c.fact_amount || 0) >= Number(c.plan_amount || 0) && c.fact_amount !== null ? (
            <span className="num" style={{ font: "800 13px 'Inter'", color: 'var(--green)' }}>{fmtR(c.fact_amount)}</span>
          ) : (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input className="inline-input" placeholder="частично ₽" inputMode="numeric"
                defaultValue={c.fact_amount ?? ''}
                onBlur={(e) => { if (String(c.fact_amount ?? '') !== e.target.value) saveFact(c, e.target.value); }} />
              <button title="Оплачено полностью"
                onClick={() => saveFact(c, String(c.plan_amount))}
                style={{ width: 38, height: 34, borderRadius: 10, border: '1px solid var(--am-line)', background: 'var(--am-soft)', color: 'var(--am)', font: "800 15px 'Inter'", cursor: 'pointer' }}>✓</button>
            </div>
          )}
          <div style={{ marginTop: 4 }}>
            {Number(c.fact_amount || 0) >= Number(c.plan_amount || 0) && c.fact_amount !== null
              ? <span className="badge bg-gr">оплачено</span>
              : Number(c.fact_amount || 0) > 0
                ? <span className="badge bg-am">частично</span>
                : <span className="badge bg-rd">не оплачено</span>}
          </div>
        </div>
      </div>
      {c.comment && <div style={{ fontSize: 10.5, color: 'var(--dim)', marginTop: 6 }}>{c.comment}</div>}
    </div>
  );

  return (
    <div>
      <div className="chips" style={{ marginTop: 10 }}>
        {properties.map((p) => (
          <span key={p.id} className={'chip' + (propId === p.id ? ' on' : '')} onClick={() => setPropId(p.id)}>{p.name}</span>
        ))}
      </div>
      <div className="row" style={{ cursor: 'default' }}>
        <button className="btn sec sm" style={{ width: 46, margin: 0 }} onClick={() => setPeriod(shiftMonth(period, -1))}>←</button>
        <div style={{ textAlign: 'center' }}>
          <b style={{ font: "800 14px 'Inter'" }}>{monthLabel(period)}</b>
          <div style={{ fontSize: 10, fontWeight: 700, color: d.locked ? 'var(--green)' : 'var(--am)' }}>
            {d.locked ? '🔒 закрыт' : '⏳ открыт'}
          </div>
        </div>
        <button className="btn sec sm" style={{ width: 46, margin: 0 }} onClick={() => setPeriod(shiftMonth(period, 1))}>→</button>
      </div>

      {msg && <div className="ok">{msg}</div>}

      <div className="seclbl">Доходы · аренда</div>
      {rent.length === 0 && !d.locked && (
        <button className="btn sm" onClick={generate}>Сформировать начисления из договоров</button>
      )}
      {rent.map(chargeRow)}

      <div className="seclbl">Доходы · коммуналка</div>
      {util.map(chargeRow)}
      {!d.locked && !utilOpen && (
        <button className="btn sec sm" onClick={() => { setUtilOpen(true); setSvcId(d.services[0]?.id); }}>
          + Распределить счёт (отопление, мойка…)
        </button>
      )}
      {utilOpen && (
        <div className="card">
          <div className="field"><label>Услуга · метод</label>
            <select value={svcId || ''} onChange={(e) => setSvcId(e.target.value)}>
              {d.services.map((s) => <option key={s.id} value={s.id}>{s.title} — {METHODS[s.method]}</option>)}
            </select></div>
          {svc && svc.method !== 'fixed' && (
            <div className="field"><label>Сумма по счёту, ₽</label>
              <input inputMode="numeric" value={svcSum} onChange={(e) => setSvcSum(e.target.value)} placeholder="58 000" /></div>
          )}
          <table className="t">
            <thead><tr><th>Арендатор</th><th className="r">₽</th></tr></thead>
            <tbody>
              {calc.map((c, i) => (
                <tr key={i}><td>{c.l.organizations?.name}</td>
                  <td className="r" style={{ color: 'var(--am)' }}>{fmt(c.pay)}</td></tr>
              ))}
              {svc && svc.method === 'building_area' && baseArea > tenantsArea && (
                <tr><td style={{ color: 'var(--dim)' }}>Остаток → собственник</td>
                  <td className="r" style={{ color: 'var(--dim)' }}>{fmt(amount * (baseArea - tenantsArea) / baseArea)}</td></tr>
              )}
            </tbody>
          </table>
          <div className="btnrow">
            <button className="btn sm" onClick={issueUtil}>Выставить всем</button>
            <button className="btn sec sm" onClick={() => setUtilOpen(false)}>Отмена</button>
          </div>
        </div>
      )}

      <div className="seclbl">Расходы</div>
      {d.expenses.map((e) => (
        <div className="row" key={e.id} style={{ cursor: 'default' }}>
          <div>
            <div className="nm">{e.title}</div>
            {e.org_id && <div className="meta">общий расход · вся организация</div>}
            {e.comment && <div className="meta">{e.comment}</div>}
          </div>
          <div className="amt num">{fmtR(e.fact_amount ?? e.plan_amount)}</div>
        </div>
      ))}
      {!d.locked && (
        <div className="card">
          <div className="grid2">
            <div className="field"><label>Статья</label>
              <input value={newExp.title} placeholder="З/П управляющего"
                onChange={(e) => setNewExp({ ...newExp, title: e.target.value })} /></div>
            <div className="field"><label>Сумма ₽</label>
              <input inputMode="numeric" value={newExp.amount}
                onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })} /></div>
          </div>
          <label style={{ fontSize: 11.5, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4, fontWeight: 600, color: 'var(--dim)' }}>
            <input type="checkbox" checked={newExp.shared} style={{ width: 'auto' }}
              onChange={(e) => setNewExp({ ...newExp, shared: e.target.checked })} />
            Общий расход организации (бухгалтер, налоги — не по объекту)
          </label>
          <button className="btn sec sm" onClick={addExpense}>+ Расход</button>
        </div>
      )}

      <div className="seclbl">Итог месяца</div>
      <div className="card" style={{ padding: '10px 14px' }}>
        <table className="t"><tbody>
          <tr><td>Доходы факт / план</td>
            <td className="r">{fmt(fact)} / {fmt(plan)}{plan > 0 ? ` · ${Math.round(fact / plan * 100)}%` : ''}</td></tr>
          <tr><td>Расходы</td><td className="r" style={{ color: 'var(--red)' }}>{fmt(expTotal)}</td></tr>
          <tr><td><b>Результат</b></td><td className="r"><b style={{ color: 'var(--green)' }}>{fmt(fact - expTotal)}</b></td></tr>
        </tbody></table>
      </div>
      {d.locked
        ? <div className="note">🔒 Месяц закрыт — это отчёт. Экспорт ниже.</div>
        : <button className="btn" onClick={closeMonth}>Закрыть {monthLabel(period).split(' ')[0].toLowerCase()} 🔒</button>}
      <button className="btn sec sm" onClick={exportCsv}>Экспорт месяца (Excel/CSV)</button>
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <MonthView {...ctx} />}</AppShell>;
}
