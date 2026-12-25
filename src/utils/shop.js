/** Who a shop block is for. Matches the backend's `audience` values. */
export const AUDIENCES = { all: 'Everyone', retail: 'Retail customers', b2b: 'B2B buyers' };

/** { value: label } -> Select / FilterChips options. */
export const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));

/** What shoppers see of a collection right now: hidden, scheduled, ended or live. */
export const collectionStatus = (collection, now = Date.now()) => {
  if (!collection.is_active) return 'hidden';
  if (collection.starts_at && new Date(collection.starts_at).getTime() > now) return 'scheduled';
  if (collection.ends_at && new Date(collection.ends_at).getTime() <= now) return 'ended';
  return 'live';
};
