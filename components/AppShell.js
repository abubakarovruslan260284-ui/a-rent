'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { sb } from '@/lib/supabase';

const IC = {
  home: <svg className="i" viewBox="0 0 24 24"><path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1Z"/></svg>,
  building: <svg className="i" viewBox="0 0 24 24"><path d="M5 21V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v16M3 21h18M9 7h1m3 0h1M9 11h1m3 0h1M9 15h1m3 0h1M19 21v-8h-3"/></svg>,
  ruble: <svg className="i" viewBox="0 0 24 24"><path d="M9 21V3h5.5a4.5 4.5 0 0 1 0 9H6.5M6.5 16H14"/></svg>,
  dots: <svg className="i" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>,
};

const NAV = [
  ['/dashboard', 'home', 'Сегодня'],
  ['/property', 'building', 'Объект'],
  ['/month', 'ruble', 'Месяц'],
  ['/more', 'dots', 'Ещё'],
];

export default function AppShell({ children }) {
  const [state, setState] = useState({ loading: true, org: null, properties: [] });
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data: { session } } = await sb().auth.getSession();
        if (!session) { router.replace('/login'); return; }
        const { data: mems } = await sb()
          .from('memberships')
          .select('org_id, role, organizations(id, name, kind)')
          .eq('user_id', session.user.id);
        const lm = (mems || []).find((m) => m.organizations && m.organizations.kind === 'landlord');
        if (!lm) { router.replace('/onboarding'); return; }
        const { data: properties } = await sb()
          .from('properties')
          .select('id, name, address, kind, floors_count, floor_area, wash_base_area')
          .eq('org_id', lm.org_id)
          .order('created_at');
        if (!properties || properties.length === 0) { router.replace('/onboarding'); return; }
        if (!alive) return;
        setState({ loading: false, org: lm.organizations, properties });
      } catch (e) {
        if (alive) setState({ loading: false, org: null, properties: [], error: String(e.message || e) });
      }
    })();
    return () => { alive = false; };
  }, [router]);

  if (state.loading) {
    return <div className="center"><div className="logo" style={{ marginBottom: 12 }}>A<b>rent</b></div><div className="spin">Загрузка…</div></div>;
  }
  if (state.error) return <div className="center"><div className="err">{state.error}</div></div>;
  if (!state.org) return null;

  return (
    <div className="shell">
      <div className="head">
        <div className="logo">A<b>rent</b></div>
        <div className="who">
          <div className="txt">
            {state.org.name} · <span style={{ color: 'var(--am)' }}>арендодатель</span><br />
            <a href="#" onClick={async (e) => { e.preventDefault(); await sb().auth.signOut(); router.replace('/login'); }}
              style={{ color: 'var(--faint)' }}>выйти</a>
          </div>
          <div className="ava"><span>{(state.org.name || 'A').trim()[0].toUpperCase()}</span></div>
        </div>
      </div>
      <div className="main">
        {typeof children === 'function' ? children({ org: state.org, properties: state.properties }) : children}
      </div>
      <nav className="nav">
        {NAV.map(([href, ic, label]) => (
          <Link key={href} href={href} className={pathname.startsWith(href) ? 'on' : ''}>
            {IC[ic]}{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
