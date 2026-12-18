/**
 * Phone-login buyers get a system email (`buyer.<phone>@phone.lubist.internal`)
 * that nobody can write to. Show what admin can act on instead (audit F-28).
 */
const SYSTEM_EMAIL_DOMAIN = '@phone.lubist.internal';

export function isSystemEmail(email) {
  return typeof email === 'string' && email.toLowerCase().endsWith(SYSTEM_EMAIL_DOMAIN);
}

/** The email to show; for a system email, the phone (or a note) instead. */
export function displayEmail(email, phone) {
  if (!email) return 'N/A';
  if (!isSystemEmail(email)) return email;
  return phone ? `Phone login · ${phone}` : 'Phone login (no email)';
}
