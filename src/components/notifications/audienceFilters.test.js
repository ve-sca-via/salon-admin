import { describe, it, expect } from 'vitest';

import { EMPTY_AUDIENCE, describeFilters, fromApiFilters, toApiFilters } from './audienceFilters';
import { inQuietHours, personalise } from './notificationText';

describe('toApiFilters', () => {
  it('sends nothing for an untouched form (= all customers)', () => {
    expect(toApiFilters(EMPTY_AUDIENCE)).toEqual({});
  });

  it('keeps only set keys and converts types', () => {
    const out = toApiFilters({
      ...EMPTY_AUDIENCE,
      cities: 'Lucknow, , Delhi',
      genders: ['female'],
      age_min: '18',
      age_max: '',
      booking_activity: 'has_booked',
      inactive_days: '30',
      has_cart_items: true,
      recipients: 'asha@example.com\n9876543210, ravi@example.com',
    });
    expect(out).toEqual({
      cities: ['Lucknow', 'Delhi'],
      genders: ['female'],
      age_min: 18,
      booking_activity: 'has_booked',
      inactive_days: 30,
      has_cart_items: true,
      emails: ['asha@example.com', 'ravi@example.com'],
      phones: ['9876543210'],
    });
  });

  it('drops booking-based filters when "never booked" is chosen (the backend rejects the mix)', () => {
    const out = toApiFilters({
      ...EMPTY_AUDIENCE,
      booking_activity: 'never_booked',
      inactive_days: '30',
      booked_salon_ids: ['s1'],
      favorited_salon_ids: ['s2'],
    });
    expect(out).toEqual({ booking_activity: 'never_booked', favorited_salon_ids: ['s2'] });
  });

  it('round-trips through fromApiFilters', () => {
    const api = {
      cities: ['Lucknow'],
      genders: ['male', 'other'],
      age_min: 20,
      age_max: 40,
      inactive_days: 60,
      booked_salon_ids: ['s1'],
      has_product_orders: true,
      emails: ['a@example.com'],
      phones: ['+919876543210'],
    };
    expect(toApiFilters(fromApiFilters(api))).toEqual(api);
  });
});

describe('describeFilters', () => {
  it('summarises a filter set in plain words', () => {
    expect(describeFilters({})).toBe('All customers');
    expect(
      describeFilters({ cities: ['Lucknow'], inactive_days: 30, booked_salon_ids: ['s1'] }, { s1: 'Glow Studio' }),
    ).toBe('Lucknow · no booking in 30+ days · booked at Glow Studio');
  });
});

describe('notificationText', () => {
  it('fills personalisation tokens with sample values', () => {
    expect(personalise('Hi {first_name}, offers in {city}')).toBe('Hi Asha, offers in Lucknow');
  });

  it('knows the IST quiet hours regardless of the browser timezone', () => {
    // 16:30 UTC = 22:00 IST (quiet), 02:29 UTC = 07:59 IST (quiet), 02:30 UTC = 08:00 IST (open)
    expect(inQuietHours(new Date('2026-11-29T16:30:00Z'))).toBe(true);
    expect(inQuietHours(new Date('2026-11-29T02:29:00Z'))).toBe(true);
    expect(inQuietHours(new Date('2026-11-29T02:30:00Z'))).toBe(false);
    expect(inQuietHours(new Date('2026-11-29T16:29:00Z'))).toBe(false);
  });
});
