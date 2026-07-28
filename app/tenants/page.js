'use client';
import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { sb } from '@/lib/supabase';
import { fmt, fmtR } from '@/lib/format';

function Tenants({ properties }) {
  const propIds = properties.map((p) => p.id);
  const [leases, setLeases] = useState(null);
  const [freeUnits, setFreeUnits] = useState([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', unit_id: '', rent: '', subsidized: false, deposit: '' });
  const [err, setErr] = useState('');
  const [inviteFor, setInviteFor] = useState(null); // {leaseId, code}

  async function load() {
    const [{ data: ls }, { data: us }] = await Promise.all([
      sb().from('leases')
        .select('id, unit_id, monthly_rent, is_subsidized, deposit, status, organizations:tenant_org_id(name), units:unit_id(floor, area, unit_type, property_id)')
        .eq('status', 'active'),
      sb().from('units').select('id, floor, area, unit_type, property_id, phase').in('property_id', propIds).neq('phase', 'leased'),
    ]);
    setLeases((ls || []).filter((l) => l.units && propIds.includes(l.units.property_id)));
    setFreeUnits(us || []);
  }
  useEffect(() => { load(); }, []);

  async function createLease() {
    setErr('');
    try {
      if (!form.name.trim()) throw new Error('Название арендатора');
      if (!form.unit_id) throw new Error('Выберите помещение');
      const rent = Number(String(form.rent).replace(/\s/g, '')) || 0;
      const { data: org, error: e1 } = await sb().from('organizations')
        .insert({ name: form.name.trim(), kind: 'tenant' }).select().single();
      if (e1) throw e1;
      const { data: lease, error: e2 } = await sb().from('leases').insert({
        unit_id: form.unit_id, tenant_org_id: org.id, monthly_rent: rent,
        is_subsidized: !!form.subsidized, deposit: Number(String(form.deposit).replace(/\s/g, '')) || 0,
        start_date: new Date().toISOString().slice(0, 10),
      }).select().single();
      if (e2) throw e2;
      const { error: e3 } = await sb().from('units').update({ phase: 'leased' }).eq('id', form.unit_id);
      if (e3) throw e3;
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await sb().from('invites').insert({ lease_id: lease.id, code });
      setAdding(false);
      setForm({ name: '', unit_id: '', rent: '', subsidized: false, deposit: '' });
      setInviteFor({ name: org.name, code });
      load();
    } catch (e) { setErr(e.message || String(e)); }
  }

  async function showInvite(leaseId, name) {
    const { data } = await sb().from('invites').select('code').eq('lease_id', leaseId).eq('status', 'pending').limit(1);
    let code = data && data[0] && data[0].code;
    if (!code) {
      code = String(Math.floor(100000 + Math.random() * 900000));
      await sb().from('invites').insert({ lease_id: leaseId, code });
    }
    setInviteFor({ name, code });
  }

  async function endLease(l) {
    if (!window.confirm(`Расторгнуть договор с «${l.organizations?.name}»? История и долги сохранятся в архиве.`)) return;
    await sb().from('leases').update({ status: 'archived', end_date: new Date().toISOString().slice(0, 10) }).eq('id', l.id);
    await sb().from('units').update({ phase: 'vacant' }).eq('id', l.unit_id);
    load();
  }

  if (!leases) return <div className="spin">Загрузка…</div>;
  const propName = (pid) => properties.find((p) => p.id === pid)?.name || '';

  return (
    <div>
      <h1 className="pg">Арендаторы</h1>
      <p className="sub">{leases.length} активных договоров</p>

      {inviteFor && (
        <div className="card" style={{ borderColor: 'var(--accent)' }}>
          <div className="l">Код приглашения — {inviteFor.name}</div>
          <div className="v am" style={{ fontSize: 24, letterSpacing: 4 }}>{inviteFor.code}</div>
          <div className="n">Передайте арендатору: он введёт код при входе в A-rent и получит доступ к своим счетам (этап 2).</div>
          <button className="btn sec sm" onClick={() => setInviteFor(null)}>Скрыть</button>
        </div>
      )}

      {leases.map((l) => (
        <div className="row" key={l.id} style={{ cursor: 'default' }}>
          <div>
            <div className="nm">{l.organizations?.name}</div>
            <div className="meta">{propName(l.units.property_id)} · этаж {l.units.floor} · {fmt(l.units.area)} м²</div>
            <div className="meta">
              <a href="#" style={{ color: 'var(--accent)' }} onClick={(e) => { e.preventDefault(); showInvite(l.id, l.organizations?.name); }}>код приглашения</a>
              {' · '}
              <a href="#" style={{ color: 'var(--dim)' }} onClick={(e) => { e.preventDefault(); endLease(l); }}>расторгнуть</a>
            </div>
          </div>
          <div className="amt">
            {l.is_subsidized ? <span className="badge bg-gy">льготно</span> : fmtR(l.monthly_rent)}
            {Number(l.deposit) > 0 && <div className="meta">депозит {fmtR(l.deposit)}</div>}
          </div>
        </div>
      ))}

      {adding ? (
        <div className="card">
          <div className="field"><label>Арендатор (компания или ФИО)</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></div>
          <div className="field"><label>Помещение</label>
            <select value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: e.target.value })}>
              <option value="">— выберите свободное —</option>
              {freeUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {propName(u.property_id)} · этаж {u.floor} · {fmt(u.area)} м² ({u.unit_type})
                </option>
              ))}
            </select></div>
          <div className="grid2">
            <div className="field"><label>Аренда ₽/мес</label>
              <input inputMode="numeric" value={form.rent} onChange={(e) => setForm({ ...form, rent: e.target.value })} /></div>
            <div className="field"><label>Депозит ₽</label>
              <input inputMode="numeric" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} /></div>
          </div>
          <label style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <input type="checkbox" checked={form.subsidized} style={{ width: 'auto' }}
              onChange={(e) => setForm({ ...form, subsidized: e.target.checked })} />
            Льготные условия (без аренды)
          </label>
          {err && <div className="err">{err}</div>}
          <div className="btnrow">
            <button className="btn sm" onClick={createLease}>Заселить</button>
            <button className="btn sec sm" onClick={() => setAdding(false)}>Отмена</button>
          </div>
        </div>
      ) : (
        <button className="btn sec sm" onClick={() => setAdding(true)}
          disabled={freeUnits.length === 0}>
          {freeUnits.length ? '+ Добавить арендатора' : 'Нет свободных помещений — добавьте в «Объектах»'}
        </button>
      )}
    </div>
  );
}

export default function Page() {
  return <AppShell>{(ctx) => <Tenants {...ctx} />}</AppShell>;
}
