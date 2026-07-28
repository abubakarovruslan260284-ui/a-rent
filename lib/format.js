export const fmt = (n) =>
  (n === null || n === undefined || isNaN(n)) ? '—' : Math.round(Number(n)).toLocaleString('ru-RU');

export const fmtR = (n) => (fmt(n) === '—' ? '—' : fmt(n) + ' ₽');

export const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

export function monthKey(d) {
  // Date | 'YYYY-MM-01' -> 'YYYY-MM-01'
  const dt = typeof d === 'string' ? new Date(d) : d;
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

export function monthLabel(key) {
  const dt = new Date(key);
  return `${MONTHS[dt.getMonth()]} ${dt.getFullYear()}`;
}

export function shiftMonth(key, delta) {
  const dt = new Date(key);
  dt.setMonth(dt.getMonth() + delta);
  return monthKey(dt);
}

export function normPhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d;
}
