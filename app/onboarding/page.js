'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';

const UNIT_TYPES = ['Офис', 'Склад', 'Ресторан', 'Магазин', 'Медицина', 'Образование', 'Спорт', 'Производство', 'Другое'];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [orgName, setOrgName] = useState('');
  const [propName, setPropName] = useState('');
  const [address, setAddress] = useState('');
  const [floors, setFloors] = useState('');
  const [floorArea, setFloorArea] = useState('');
  const [units, setUnits] = useState([{ floor: '1', area: '', unit_type: 'Офис' }]);
  const [session, setSession] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: { session: s } } = await sb().auth.getSession();
      if (!s) { router.replace('/login'); return; }
      setSession(s);
    })();
  }, [router]);

  function setUnit(i, key, val) {
    setUnits((u) => u.map((x, j) => (j === i ? { ...x, [key]: val } : x)));
  }

  async function finish() {
    setErr(''); setBusy(true);
    try {
      if (!orgName.trim()) throw new Error('Укажите название (ваше имя или компанию)');
      if (!propName.trim()) throw new Error('Укажите название объекта');
      const goodUnits = units.filter((u) => Number(u.area) > 0);

      const { data: org, error: e1 } = await sb().from('organizations')
        .insert({ name: orgName.trim(), kind: 'landlord' }).select().single();
      if (e1) throw e1;

      const { error: e2 } = await sb().from('memberships')
        .insert({ org_id: org.id, user_id: session.user.id, role: 'owner' });
      if (e2) throw e2;

      const fc = Number(floors) || null;
      const fa = Number(floorArea) || null;
      const { data: prop, error: e3 } = await sb().from('properties')
        .insert({
          org_id: org.id, name: propName.trim(), address: address.trim() || null,
          floors_count: fc, floor_area: fa, wash_base_area: fc && fa ? fc * fa : null,
        }).select().single();
      if (e3) throw e3;

      if (goodUnits.length) {
        const rows = goodUnits.map((u, i) => ({
          property_id: prop.id, floor: String(u.floor || ''), area: Number(u.area),
          unit_type: u.unit_type, phase: 'vacant', sort: i + 1,
        }));
        const { error: e4 } = await sb().from('units').insert(rows);
        if (e4) throw e4;
      }
      router.replace('/dashboard');
    } catch (e) {
      setErr(e.message || String(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="center">
      <div className="auth-box">
        <div className="brand" style={{ fontSize: 22, textAlign: 'center', marginBottom: 4 }}>
          A-<span style={{ color: 'var(--accent)' }}>rent</span>
        </div>
        <p className="sub" style={{ textAlign: 'center' }}>Настройка · шаг {step} из 3</p>

        {step === 1 && (
          <div>
            <h1 className="pg">Кто вы?</h1>
            <div className="field">
              <label>Ваше имя или название компании</label>
              <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="ИП Иванов / ООО Актив" autoFocus />
            </div>
            <button className="btn" onClick={() => orgName.trim() ? setStep(2) : setErr('Укажите название')}>Дальше</button>
            {err && <div className="err">{err}</div>}
            <div className="note">Арендуете помещение и получили код приглашения? Кабинет арендатора появится на этапе 2 — пока приложение настраивается для арендодателей.</div>
          </div>
        )}

        {step === 2 && (
          <div>
            <h1 className="pg">Первый объект</h1>
            <div className="field"><label>Название</label>
              <input value={propName} onChange={(e) => setPropName(e.target.value)} placeholder="БЦ «Центральный»" autoFocus /></div>
            <div className="field"><label>Адрес (необязательно)</label>
              <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="г. Грозный, ул. …" /></div>
            <div className="grid2">
              <div className="field"><label>Этажей</label>
                <input inputMode="numeric" value={floors} onChange={(e) => setFloors(e.target.value)} placeholder="5" /></div>
              <div className="field"><label>Площадь этажа, м²</label>
                <input inputMode="numeric" value={floorArea} onChange={(e) => setFloorArea(e.target.value)} placeholder="300" /></div>
            </div>
            <button className="btn" onClick={() => propName.trim() ? setStep(3) : setErr('Укажите название объекта')}>Дальше</button>
            <button className="btn sec sm" onClick={() => setStep(1)}>← Назад</button>
            {err && <div className="err">{err}</div>}
          </div>
        )}

        {step === 3 && (
          <div>
            <h1 className="pg">Помещения</h1>
            <p className="sub">Добавьте хотя бы одно — остальные можно позже.</p>
            {units.map((u, i) => (
              <div className="grid3" key={i}>
                <div className="field"><label>Этаж</label>
                  <input value={u.floor} onChange={(e) => setUnit(i, 'floor', e.target.value)} /></div>
                <div className="field"><label>Площадь м²</label>
                  <input inputMode="numeric" value={u.area} onChange={(e) => setUnit(i, 'area', e.target.value)} /></div>
                <div className="field"><label>Тип</label>
                  <select value={u.unit_type} onChange={(e) => setUnit(i, 'unit_type', e.target.value)}>
                    {UNIT_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select></div>
              </div>
            ))}
            <button className="btn sec sm" onClick={() => setUnits([...units, { floor: '1', area: '', unit_type: 'Офис' }])}>
              + Ещё помещение
            </button>
            {err && <div className="err">{err}</div>}
            <button className="btn" onClick={finish} disabled={busy}>{busy ? 'Создаём…' : 'Готово — в приложение'}</button>
            <button className="btn sec sm" onClick={() => setStep(2)}>← Назад</button>
          </div>
        )}
      </div>
    </div>
  );
}
