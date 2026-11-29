/**
 * Shared helpers for the Notifications page and editor.
 * Kept out of the component files so React fast refresh keeps working.
 */

/** Sample values used to preview `{first_name}` / `{city}` personalisation. */
export const SAMPLE = { first_name: 'Asha', city: 'Lucknow' };

export const personalise = (text) =>
  (text || '').replaceAll('{first_name}', SAMPLE.first_name).replaceAll('{city}', SAMPLE.city);

// Mirrors NOTIFICATION_QUIET_HOURS_START/END on the backend (IST).
export const QUIET_START = 22;
export const QUIET_END = 8;

/** IST hour for a Date, without depending on the browser's timezone. */
const istHour = (date) => Math.floor((((date.getTime() / 3_600_000 + 5.5) % 24) + 24) % 24);

export const inQuietHours = (date) => {
  const h = istHour(date);
  return h >= QUIET_START || h < QUIET_END;
};
