/** Who a shop block is for. Matches the backend's `audience` values. */
export const AUDIENCES = { all: 'Everyone', retail: 'Retail customers', b2b: 'B2B buyers' };

/** { value: label } -> Select / FilterChips options. */
export const toOptions = (labels) => Object.entries(labels).map(([value, label]) => ({ value, label }));
