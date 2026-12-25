/** Dates and money, written the same way on every screen. Blank or invalid values show as "—". */

const DATE = { day: 'numeric', month: 'short', year: 'numeric' };
const TIME = { hour: 'numeric', minute: '2-digit', hour12: true };
const NONE = '—';

export const IST = 'Asia/Kolkata';

const format = (value, options, timeZone) => {
  if (value === null || value === undefined || value === '') return NONE;
  // A plain date (2026-12-20) has no time zone: keep it on the day it names.
  const isPlainDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return NONE;
  return date.toLocaleString('en-IN', { ...options, timeZone: isPlainDate ? 'UTC' : timeZone });
};

/** 20 Dec 2026. Uses the browser's time zone unless one is given. */
export const formatDate = (value, timeZone) => format(value, DATE, timeZone);

/** 20 Dec 2026, 5:29 pm */
export const formatDateTime = (value, timeZone) => format(value, { ...DATE, ...TIME }, timeZone);

/** ₹1,24,999, with paise only when there are any. */
export const formatINR = (value) => {
  if (value === null || value === undefined || value === '') return NONE;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return NONE;
  const digits = Math.abs(amount).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${amount < 0 ? '−' : ''}₹${digits}`;
};

/** ISO datetime <-> <input type="datetime-local"> value, in the browser's time zone. */
export const isoToLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const localInputToIso = (val) => (val ? new Date(val).toISOString() : null);
