'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';

const KINDS = [
  { key: 'units',     icon: '🏢', title: 'Здание с помещениями', desc: 'БЦ, ТЦ, склад — сдаю по частям: этажи, офисы, площади' },
  { key: 'whole',     icon: '🏬', title: 'Здание / помещение целиком', desc: 'Один объект — один арендатор' },
  { key: 'apartment', icon: '🏠', title: 'Квартира или дом', desc: 'Жилая аренда, без этажей и схем' },
  { key: 'parking',   icon: '🅿️', title: 'Гаражи / боксы / паркинг', desc: 'Много одинаковых юнитов' },
  { key: 'portfolio', icon: '🚪', title: 'Отдельные помещения', desc: 'Несколько площадей в разных местах' },
];
const UNIT_TYPES = ['Офис', 'Склад', 'Торговля', 'Производство', 'Другое'];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState('role');   // role | code | who | kind | details | units
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [orgName, setOrgName] = useState('');
  const [kind, setKind] = useState('units');
  const [f, setF] = useState({ name: '', address: '', floors: '', floorArea: '', area: '', rate: '', count: '', boxArea: '' });
  const [units, setUnits] = useState([{ floor: '1', area: '', unit_type: 'Офис' }]);
  const [code, setCode] = useState('');
  const [session, setSession] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: { session: s } } = await sb().auth.getSession();
      if (!s) { router.replace('/login'); return; }
      setSession(s);
    })();
  }, [router]);

  const setUnit = (i, k, v) => setUnits((u) => u.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function finish() {
    setErr(''); setBusy(true);
    try {
      if (!orgName.trim()) throw new Error('Укажите ваше имя или компанию');
      const num = (x) => Number(String(x).replace(/\s/g, '')) || null;

      const { data: org, error: e1 } = await sb().from('organizations')
        .insert({ name: orgName.trim(), kind: 'landlord' }).select().single();
      if (e1) throw e1;
      const { error: e2 } = await sb().from('memberships')
        .insert({ org_id: org.id, user_id: session.user.id, role: 'owner' });
      if (e2) throw e2;

      let propName = f.name.trim();
      if (kind === 'apartment' && !propName) propName = f.address.trim() || 'Квартира';
      if (!propName) throw new Error('Укажите название');

      const fc = num(f.floors), fa = num(f.floorArea);
      const { data: prop, error: e3 } = await sb().from('properties').insert({
        org_id: org.id, name: propName, address: f.address.trim() || null, kind,
        floors_count: kind === 'units' ? fc : null,
        floor_area: kind === 'units' ? fa : null,
        wash_base_area: kind === 'units' && fc && fa ? fc * fa : null,
      }).select().single();
      if (e3) throw e3;

      const today = new Date().toISOString().slice(0, 10);
      let rows = [];
      if (kind === 'units' || kind === 'portfolio') {
        rows = units.filter((u) => Number(u.area) > 0).map((u, i) => ({
          property_id: prop.id, floor: String(u.floor || '—'), area: Number(u.area),
          unit_type: u.unit_type, phase: 'vacant', vacant_since: today, sort: i + 1,
        }));
      } else if (kind === 'whole' || kind === 'apartment') {
        if (!num(f.area)) throw new Error('Укажите площадь');
        rows = [{
          property_id: prop.id, floor: '—', area: num(f.area), rate: num(f.rate),
          unit_type: kind === 'apartment' ? 'Квартира' : 'Целиком',
          phase: 'vacant', vacant_since: today, sort: 1,
        }];
      } else if (kind === 'parking') {
        const n = Math.min(num(f.count) || 0, 200);
        if (!n || !num(f.boxArea)) throw new Error('Укажите количество и площадь бокса');
        rows = Array.from({ length: n }, (_, i) => ({
          property_id: prop.id, floor: '—', area: num(f.boxArea), rate: num(f.rate),
          unit_type: 'Бокс № ' + (i + 1), phase: 'vacant', vacant_since: today, sort: i + 1,
        }));
      }
      if (rows.length) {
        const { error: e4 } = await sb().from('units').insert(rows);
        if (e4) throw e4;
      }
      router.replace('/dashboard');
    } catch (e) { setErr(e.message || String(e)); } finally { setBusy(false); }
  }

  const Box = ({ children }) => (
    <div className="center"><div className="auth-box">
      <div className="logo" style={{ fontSize: 22, textAlign: 'center', marginBottom: 4 }}>A<b>rent</b></div>
      {children}
    </div></div>
  );

  if (step === 'role') return (
    <Box>
      <p className="sub" style={{ textAlign: 'center' }}>Один вопрос — и настроим всё под вас</p>
      <h1 className="pg">Что вас привело?</h1>
      <div className="card" style={{ cursor: 'pointer' }} onClick={() => setStep('who')}>
        <div style={{ font: "800 14px 'Inter'" }}>🔑 Я сдаю недвижимость</div>
        <p className="sub" style={{ margin: '4px 0 0' }}>Учёт объектов, арендаторов, платежей и коммуналки</p>
      </div>
      <div className="card" style={{ cursor: 'pointer' }} onClick={() => setStep('code')}>
        <div style={{ font: "800 14px 'Inter'" }}>🏠 Я арендую</div>
        <p className="sub" style={{ margin: '4px 0 0' }}>У меня есть код приглашения от арендодателя</p>
      </div>
    </Box>
  );

  if (step === 'code') return (
    <Box>
      <h1 className="pg">Кабинет арендатора</h1>
      <div className="field"><label>Код приглашения</label>
        <input inputMode="numeric" placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} autoFocus /></div>
      <div className="note">Кабинет арендатора выходит в ближайшем обновлении — счета, история и заявки будут здесь.
        Код сохраните: он понадобится при первом входе. А пока арендодатель может присылать вам счета напрямую.</div>
      <button className="btn" onClick={() => setErr('Спасибо! Мы сообщим, когда кабинет откроется.') || null}>Проверить код</button>
      {err && <div className="ok">{err}</div>}
      <button className="btn sec sm" onClick={() => { setStep('role'); setErr(''); }}>← Назад</button>
    </Box>
  );

  if (step === 'who') return (
    <Box>
      <p className="sub" style={{ textAlign: 'center' }}>Настройка · шаг 1 из 3</p>
      <h1 className="pg">Как вас записать?</h1>
      <div className="field"><label>Имя или компания</label>
        <input value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="Руслан / ООО Актив" autoFocus /></div>
      {err && <div className="err">{err}</div>}
      <button className="btn" onClick={() => orgName.trim() ? (setErr(''), setStep('kind')) : setErr('Укажите имя')}>Дальше</button>
      <button className="btn sec sm" onClick={() => setStep('role')}>← Назад</button>
    </Box>
  );

  if (step === 'kind') return (
    <Box>
      <p className="sub" style={{ textAlign: 'center' }}>Настройка · шаг 2 из 3</p>
      <h1 className="pg">Что сдаёте?</h1>
      {KINDS.map((k) => (
        <div key={k.key} className="card" style={{ cursor: 'pointer', padding: '13px 15px' }}
          onClick={() => { setKind(k.key); setStep('details'); }}>
          <div style={{ font: "800 13.5px 'Inter'" }}>{k.icon} {k.title}</div>
          <p className="sub" style={{ margin: '3px 0 0' }}>{k.desc}</p>
        </div>
      ))}
      <button className="btn sec sm" onClick={() => setStep('who')}>← Назад</button>
    </Box>
  );

  if (step === 'details') {
    const next = () => {
      setErr('');
      if (kind === 'units') {
        if (!f.name.trim()) return setErr('Укажите название');
        setStep('units');
      } else finish();
    };
    return (
      <Box>
        <p className="sub" style={{ textAlign: 'center' }}>Настройка · шаг 3 из 3</p>
        <h1 className="pg">{KINDS.find((k) => k.key === kind)?.title}</h1>

        {kind !== 'apartment' && (
          <div className="field"><label>Название</label>
            <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })}
              placeholder={kind === 'parking' ? 'Паркинг на Ленина' : 'БЦ «Центральный»'} autoFocus /></div>
        )}
        <div className="field"><label>Адрес {kind === 'apartment' ? '' : '(необязательно)'}</label>
          <input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} placeholder="г. Грозный, ул. …" /></div>

        {kind === 'units' && (
          <div className="grid2">
            <div className="field"><label>Этажей</label>
              <input inputMode="numeric" value={f.floors} onChange={(e) => setF({ ...f, floors: e.target.value })} placeholder="5" /></div>
            <div className="field"><label>Площадь этажа, м²</label>
              <input inputMode="numeric" value={f.floorArea} onChange={(e) => setF({ ...f, floorArea: e.target.value })} placeholder="300" /></div>
          </div>
        )}
        {(kind === 'whole' || kind === 'apartment') && (
          <div className="grid2">
            <div className="field"><label>Площадь, м²</label>
              <input inputMode="numeric" value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} /></div>
            <div className="field"><label>Ставка ₽/мес или ₽/м²</label>
              <input inputMode="numeric" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} /></div>
          </div>
        )}
        {kind === 'parking' && (
          <div className="grid2">
            <div className="field"><label>Сколько боксов</label>
              <input inputMode="numeric" value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} placeholder="20" /></div>
            <div className="field"><label>Площадь бокса, м²</label>
              <input inputMode="numeric" value={f.boxArea} onChange={(e) => setF({ ...f, boxArea: e.target.value })} placeholder="18" /></div>
          </div>
        )}
        {err && <div className="err">{err}</div>}
        <button className="btn" onClick={next} disabled={busy}>
          {busy ? 'Создаём…' : kind === 'units' ? 'Дальше — помещения' : 'Готово — в приложение'}
        </button>
        <button className="btn sec sm" onClick={() => setStep('kind')}>← Назад</button>
        <div className="note">Всё можно будет изменить позже: площади, этажи, названия — редактируются в разделе «Объект».</div>
      </Box>
    );
  }

  // step === 'units'
  return (
    <Box>
      <h1 className="pg">Помещения</h1>
      <p className="sub">Добавьте хотя бы одно — остальные можно позже, прямо в шахматке.</p>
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
      <button className="btn sec sm" onClick={() => setUnits([...units, { floor: '1', area: '', unit_type: 'Офис' }])}>+ Ещё помещение</button>
      {err && <div className="err">{err}</div>}
      <button className="btn" onClick={finish} disabled={busy}>{busy ? 'Создаём…' : 'Готово — в приложение'}</button>
      <button className="btn sec sm" onClick={() => setStep('details')}>← Назад</button>
    </Box>
  );
}
