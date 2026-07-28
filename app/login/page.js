'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '@/lib/supabase';
import { normPhone } from '@/lib/format';

export default function Login() {
  const [step, setStep] = useState('phone'); // phone | code
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const router = useRouter();

  async function sendCode(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const p = normPhone(phone);
      if (p.length !== 11) throw new Error('Введите номер в формате +7 900 000-00-00');
      const { error } = await sb().auth.signInWithOtp({ phone: '+' + p });
      if (error) throw error;
      setStep('code');
    } catch (e2) {
      setErr(e2.message || String(e2));
    } finally { setBusy(false); }
  }

  async function verify(e) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const p = normPhone(phone);
      const { error } = await sb().auth.verifyOtp({ phone: '+' + p, token: code.trim(), type: 'sms' });
      if (error) throw error;
      router.replace('/dashboard');
    } catch (e2) {
      setErr(e2.message || String(e2));
    } finally { setBusy(false); }
  }

  return (
    <div className="center">
      <div className="auth-box">
        <div className="brand" style={{ fontSize: 26, textAlign: 'center', marginBottom: 6 }}>
          A-<span style={{ color: 'var(--accent)' }}>rent</span>
        </div>
        <p className="sub" style={{ textAlign: 'center' }}>Учёт аренды недвижимости</p>

        {step === 'phone' && (
          <form onSubmit={sendCode}>
            <div className="field">
              <label>Номер телефона</label>
              <input
                inputMode="tel" placeholder="+7 900 000-00-00" value={phone}
                onChange={(e) => setPhone(e.target.value)} autoFocus
              />
            </div>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy}>{busy ? 'Отправляем…' : 'Получить код по SMS'}</button>
            <div className="note">Вход и регистрация — одно и то же: если аккаунта нет, он создастся автоматически.</div>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={verify}>
            <div className="field">
              <label>Код из SMS на {phone}</label>
              <input inputMode="numeric" placeholder="123456" value={code}
                onChange={(e) => setCode(e.target.value)} autoFocus />
            </div>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button>
            <button type="button" className="btn sec sm" onClick={() => { setStep('phone'); setCode(''); setErr(''); }}>
              ← Изменить номер
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
