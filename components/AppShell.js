'use client';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { sb } from '@/lib/supabase';

const NAV = [
  ['/dashboard', '📊', 'Дашборд'],
  ['/property', '🏢', 'Объекты'],
  ['/tenants', '👥', 'Арендаторы'],
  ['/charges', '💰', 'Финансы'],
  ['/utility', '🧾', 'Коммуналка'],
];

export default function AppShell({ children, ctx }) {
  const [state, setState] = useState({ loading: true, session: null, org: null, properties: [] });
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
        const landlordMem = (mems || []).find((m) => m.organizations && m.organizations.kind === 'landlord');
        if (!landlordMem) { router.replace('/onboarding'); return; }
        const { data: properties } = await sb()
          .from('properties')
          .select('id, name, floors_count, floor_area, wash_base_area')
          .eq('org_id', landlordMem.org_id)
          .order('created_at');
        if (!properties || properties.length === 0) { router.replace('/onboarding'); return; }
        if (!alive) return;
        setState({ loading: false, session, org: landlordMem.organizations, properties });
      } catch (e) {
        if (alive) setState({ loading: false, session: null, org: null, properties: [], error: String(e.message || e) });
      }
    })();
    return () => { alive = false; };
  }, [router]);

  if (state.loading) {
    return <div className="center"><div className="brand" style={{ marginBottom: 12 }}>A-<span style={{ color: 'var(--accent)' }}>rent</span></div><div className="spin">Загрузка…</div></div>;
  }
  if (state.error) {
    return <div className="center"><div className="err">{state.error}</div></div>;
  }
  if (!state.org) return null;

  return (
    <div className="shell">
      <div className="head">
        <div className="brand">A-<span>rent</span></div>
        <div className="who">
          {state.org.name}<br />
          <a
            href="#"
            onClick={async (e) => { e.preventDefault(); await sb().auth.signOut(); router.replace('/login'); }}
            style={{ color: 'var(--dim)' }}
          >выйти</a>
        </div>
      </div>
      <div className="main">
        {typeof children === 'function' ? children({ org: state.org, properties: state.properties }) : children}
      </div>
      <nav className="nav">
        {NAV.map(([href, ic, label]) => (
          <Link key={href} href={href} className={pathname.startsWith(href) ? 'on' : ''}>
            <span className="ic">{ic}</span>{label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
