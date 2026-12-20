/** True when a form differs from the values it opened with. */
export const hasChanges = (form, initial) => JSON.stringify(form) !== JSON.stringify(initial);
