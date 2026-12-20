import { describe, it, expect } from 'vitest';
import { formatDate, formatDateTime, formatINR, IST } from './format';

describe('format', () => {
  it('writes dates and times in one style', () => {
    expect(formatDate('2026-12-20T11:59:00Z', IST)).toBe('20 Dec 2026');
    expect(formatDateTime('2026-12-20T11:59:00Z', IST)).toBe('20 Dec 2026, 5:29 pm');
    expect(formatDate('2026-12-20T20:00:00Z', IST)).toBe('21 Dec 2026');
  });

  it('keeps a plain date on its own day in every time zone', () => {
    expect(formatDate('2026-12-20', 'America/New_York')).toBe('20 Dec 2026');
  });

  it('writes rupees the Indian way, with paise only when present', () => {
    expect(formatINR(124999)).toBe('₹1,24,999');
    expect(formatINR('99.5')).toBe('₹99.50');
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(-50)).toBe('−₹50');
  });

  it.each([null, undefined, '', 'nonsense'])('shows a dash for %s', (value) => {
    expect([formatDate(value), formatDateTime(value), formatINR(value)]).toEqual(['—', '—', '—']);
  });
});
