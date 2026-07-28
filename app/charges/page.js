'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR, monthKey, monthLabel, shiftMonth } from '@/lib/format';

function Charges({ properties }) {
  const propIds = properties.map((p) => p.id);
  const [period, setPeriod] = useState(monthKey(new Date()));
  const [tab, setTab] = useState('income'); // income | expense
  const [charges, setCharges] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [leases, setLeases] = useState([]);
  const [msg, setMsg] = useState('');
  const [newExp, setNewExp] = useState({ title: '', amount: '' });

  async function load() {
    const [{ data: ch }, { data: ex }, { data: ls }] = await Promise.all([
      sb().from('charges')
        .select('id, property_id, period, kind, title, plan_amount, fact_amount, comment, leases:lease_id(organizations:tenant_org_id(name))')
        .eq('period', period).in('property_id', propIds).order('created_at'),
      sb().from('expenses').select('*').eq('period', period).in('property_id', propIds),
      sb().from('leases')
        .select('id, monthly_rent, is_subsidized, units:unit_id(property_id)')
        .eq('status', 'active'),
    ]);
    setCharges(ch || []);
    setExpenses(ex || []);
    setLeases((ls || []).filter((l) => l.units && propIds.includes(l.units.property_id)));
  }
  useEffect(() => { setCharges(null); setMsg(''); load(); }, [period]);

  async function generate() {
    setMsg('');
    const { data: existingRent } = await sb().from('charges')
      .select('lease_id').eq('period', period).eq('kind', 'rent').in('property_id', propIds);
    const done = new Set((existingRent || []).map((r) => r.lease_id));
    const rows = leases
      .filter((l) => !l.is_subsidized && !done.has(l.id))
      .map((l) => ({
        property_id: l.units.property_id, lease_id: l.id, period,
        kind: 'rent', title: 'Аренда', plan_amount: Number(l.monthly_rent || 0),
      }));
    if (!rows.length) { setMsg('Все начисления за этот месяц уже созданы.'); return; }
    const { error } = await sb().from('charges').insert(rows);
    setMsg(error ? error.message : `Создано начислений: ${rows.length}`);
    load();
  }

  async function saveFact(c, val, comment) {
    const fact = val === '' ? null : Number(String(val).replace(/\s/g, ''));
    await sb().from('charges').update({ fact_amount: fact, comment: comment ?? c.comment }).eq('id', c.id);
    load();
  }

  async function addExpense() {
    if (!newExp.title.trim() || !newExp.amount) return;
    await sb().from('expenses').insert({
      property_id: propIds[0], period, title: newExp.title.trim(),
      plan_amount: Number(String(newExp.amount).replace(/\s/g, '')) || 0,
      fact_amount: Number(String(newExp.amount).replace(/\s/g, '')) || 0,
    });
    setNewExp({ title: '', amount: '' });
    load();
  }

  if (!charges) return <div className="spin">Загрузка…</div>;

  const plan = charges.reduce((s, c) => s + Number(c.plan_amount || 0), 0);
  const fact = charges.reduce((s, c) => s + Number(c.fact_amount || 0), 0);
  const expTotal = expenses.reduce((s, e) => s + Number(e.fact_amount ?? e.plan_amount ?? 0), 0);

  return (
    <div>
      <div className="row" style={{ cursor: 'default' }}>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, -1))}>←</button>
        <b>{monthLabel(period)}</b>
        <button className="btn sec sm" style={{ width: 44 }} onClick={() => setPeriod(shiftMonth(period, 1))}>→</button>
      </div>

      <div className="chips">
        <span className={'chip' + (tab === 'income' ? ' on' : '')} onClick={() => setTab('income')}>💰 Доходы</span>
        <span className={'chip' + (tab === 'expense' ? ' on' : '')} onClick={() => setTab('expense')}>💸 Расходы</span>
      </div>

      {tab === 'income' && (
        <div>
          {charges.length === 0 && (
            <div className="note">Начислений за месяц нет. Кнопка ниже создаст строку «Аренда» по каждому активному договору (льготные пропускаются).</div>
          )}
          {charges.map((c) => (
            <div className="card" key={c.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <div>
                  <div className="nm" style={{ fontWeight: 600, fontSize: 13 }}>
                    {c.leases?.organizations?.name || c.title}
                  </div>
                  <div className="meta" style={{ color: 'var(--dim)', fontSize: 11 }}>
                    {c.kind === 'rent' ? 'Аренда' : c.title} · план {fmtR(c.plan_amount)}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <input
                    className="inline-input" placeholder="факт ₽" inputMode="numeric"
                    defaultValue={c.fact_amount ?? ''}
                    onBlur={(e) => { if (String(c.fact_amount ?? '') !== e.target.value) saveFact(c, e.target.value); }}
                  />
                  <div className="meta" style={{ marginTop: 4 }}>
                    {Number(c.fact_amount || 0) >= Number(c.plan_amount || 0) && c.fact_amount !== null
                      ? <span className="badge bg-gr">оплачено</span>
                      : c.fact_amount !== null && Number(c.fact_amount) > 0
                        ? <span className="badge bg-am">частично</span>
                        : <span className="badge bg-rd">не оплачено</span>}
                  </div>
                </div>
              </div>
              <input
                style={{ width: '100%', marginTop: 8, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--dim)', padding: '6px 9px', fontSize: 11.5, outline: 'none' }}
                placeholder="комментарий (зачёт ремонта, неполный месяц…)"
                defaultValue={c.comment ?? ''}
                onBlur={(e) => { if ((c.comment ?? '') !== e.target.value) saveFact(c, c.fact_amount ?? '', e.target.value); }}
              />
            </div>
          ))}
          <button className="btn sm" onClick={generate}>Сформировать начисления месяца</button>
          {msg && <div className="ok">{msg}</div>}
          <div className="card">
            <table className="t">
              <tbody>
                <tr><td>ИТОГО план</td><td className="r">{fmtR(plan)}</td></tr>
                <tr><td>ИТОГО факт</td><td className="r" style={{ color: 'var(--accent)' }}>{fmtR(fact)}</td></tr>
                <tr><td>Результат (факт − расходы)</td><td className="r" style={{ color: 'var(--green)' }}>{fmtR(fact - expTotal)}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expense' && (
        <div>
          {expenses.map((e) => (
            <div className="row" key={e.id} style={{ cursor: 'default' }}>
              <div className="nm">{e.title}</div>
              <div className="amt">{fmtR(e.fact_amount ?? e.plan_amount)}</div>
            </div>
          ))}
          <div className="card">
            <div className="grid2">
              <div className="field"><label>Статья</label>
                <input value={newExp.title} placeholder="З/П управляющего"
                  onChange={(e) => setNewExp({ ...newExp, title: e.target.value })} /></div>
              <div className="field"><label>Сумма ₽</label>
                <input inputMode="numeric" value={newExp.amount}
                  onChange={(e) => setNewExp({ ...newExp, amount: e.target.value })} /></div>
            </div>
            <button className="btn sm" onClick={addExpense}>+ Добавить расход</button>
          </div>
          <div className="card"><table className="t"><tbody>
            <tr><td>ИТОГО расходы</td><td className="r" style={{ color: 'var(--red)' }}>{fmtR(expTotal)}</td></tr>
          </tbody></table></div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <Charges {...ctx} />}</AppShell>;
}
