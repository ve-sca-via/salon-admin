/**
 * Audience filter form state <-> the backend's AudienceFilters
 * (backend/app/schemas/request/notification.py). The form keeps strings so
 * inputs stay controlled; the API gets only the keys that are set.
 */

export const EMPTY_AUDIENCE = {
  cities: '',
  genders: [],
  age_min: '',
  age_max: '',
  signed_up_after: '',
  signed_up_before: '',
  booking_activity: 'any',
  inactive_days: '',
  booked_salon_ids: [],
  favorited_salon_ids: [],
  has_cart_items: false,
  has_product_orders: false,
  recipients: '', // emails and/or phones, one per line or comma-separated
};

const splitList = (text) =>
  (text || '')
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean);

const toInt = (value) => {
  const n = parseInt(value, 10);
  return Number.isFinite(n) ? n : undefined;
};

export function toApiFilters(form) {
  const out = {};
  const cities = splitList(form.cities);
  if (cities.length) out.cities = cities;
  if (form.genders.length) out.genders = form.genders;
  if (toInt(form.age_min) !== undefined) out.age_min = toInt(form.age_min);
  if (toInt(form.age_max) !== undefined) out.age_max = toInt(form.age_max);
  if (form.signed_up_after) out.signed_up_after = form.signed_up_after;
  if (form.signed_up_before) out.signed_up_before = form.signed_up_before;
  if (form.booking_activity && form.booking_activity !== 'any') out.booking_activity = form.booking_activity;
  if (form.booking_activity !== 'never_booked') {
    if (toInt(form.inactive_days) !== undefined) out.inactive_days = toInt(form.inactive_days);
    if (form.booked_salon_ids.length) out.booked_salon_ids = form.booked_salon_ids;
  }
  if (form.favorited_salon_ids.length) out.favorited_salon_ids = form.favorited_salon_ids;
  if (form.has_cart_items) out.has_cart_items = true;
  if (form.has_product_orders) out.has_product_orders = true;
  const recipients = splitList(form.recipients);
  const emails = recipients.filter((r) => r.includes('@'));
  const phones = recipients.filter((r) => !r.includes('@'));
  if (emails.length) out.emails = emails;
  if (phones.length) out.phones = phones;
  return out;
}

export function fromApiFilters(filters = {}) {
  return {
    ...EMPTY_AUDIENCE,
    cities: (filters.cities || []).join(', '),
    genders: filters.genders || [],
    age_min: filters.age_min ?? '',
    age_max: filters.age_max ?? '',
    signed_up_after: filters.signed_up_after || '',
    signed_up_before: filters.signed_up_before || '',
    booking_activity: filters.booking_activity || 'any',
    inactive_days: filters.inactive_days ?? '',
    booked_salon_ids: filters.booked_salon_ids || [],
    favorited_salon_ids: filters.favorited_salon_ids || [],
    has_cart_items: Boolean(filters.has_cart_items),
    has_product_orders: Boolean(filters.has_product_orders),
    recipients: [...(filters.emails || []), ...(filters.phones || []), ...(filters.user_ids || [])].join('\n'),
  };
}

/** One-line human summary of a stored filter set, for the campaign list. */
export function describeFilters(filters = {}, salonNameById = {}) {
  const parts = [];
  if (filters.emails?.length || filters.phones?.length || filters.user_ids?.length) {
    const n = (filters.emails?.length || 0) + (filters.phones?.length || 0) + (filters.user_ids?.length || 0);
    parts.push(`${n} specific ${n === 1 ? 'person' : 'people'}`);
  }
  if (filters.cities?.length) parts.push(filters.cities.join(', '));
  if (filters.genders?.length) parts.push(filters.genders.join('/'));
  if (filters.age_min != null || filters.age_max != null) {
    parts.push(`age ${filters.age_min ?? 13}–${filters.age_max ?? '∞'}`);
  }
  if (filters.booking_activity === 'never_booked') parts.push('never booked');
  if (filters.booking_activity === 'has_booked') parts.push('has booked');
  if (filters.inactive_days) parts.push(`no booking in ${filters.inactive_days}+ days`);
  const names = (ids) => ids.map((id) => salonNameById[id] || 'a salon').join(', ');
  if (filters.booked_salon_ids?.length) parts.push(`booked at ${names(filters.booked_salon_ids)}`);
  if (filters.favorited_salon_ids?.length) parts.push(`favourited ${names(filters.favorited_salon_ids)}`);
  if (filters.has_cart_items) parts.push('items in cart');
  if (filters.has_product_orders) parts.push('bought products');
  if (filters.signed_up_after || filters.signed_up_before) {
    parts.push(`signed up ${filters.signed_up_after || '…'} → ${filters.signed_up_before || '…'}`);
  }
  return parts.length ? parts.join(' · ') : 'All customers';
}
