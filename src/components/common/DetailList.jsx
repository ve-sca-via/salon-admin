import { displayEmail, isSystemEmail } from '../../utils/displayEmail';

const LINK = 'font-medium text-blue-700 hover:underline max-lg:inline-flex max-lg:min-h-8 max-lg:items-center';

export const PhoneLink = ({ phone }) => (phone ? <a href={`tel:${phone}`} className={LINK}>{phone}</a> : null);

/** A phone-login account has a system address nobody can write to, so it gets no link. */
export const EmailLink = ({ email }) => {
  if (!email) return null;
  if (isSystemEmail(email)) return displayEmail(email);
  return <a href={`mailto:${email}`} className={LINK}>{email}</a>;
};

/**
 * Read-only label/value rows, two across. `rows`: [label, value, { wide }].
 * Falsy rows are left out; an empty value shows as "—".
 */
export const DetailList = ({ rows }) => (
  <dl className="info-grid rounded-lg bg-gray-50 p-3 sm:p-4">
    {rows.filter(Boolean).map(([label, value, { wide = false } = {}]) => (
      <div key={label} className={wide ? 'col-span-2' : ''}>
        <dt className="text-sm text-gray-600">{label}</dt>
        <dd className="whitespace-pre-wrap font-medium text-gray-900">
          {value === null || value === undefined || value === '' ? '—' : value}
        </dd>
      </div>
    ))}
  </dl>
);

/** A titled block inside a details dialog. */
export const DetailSection = ({ title, children }) => (
  <section>
    <h3 className="mb-2 text-base font-semibold text-gray-900 sm:mb-3 sm:text-lg">{title}</h3>
    {children}
  </section>
);
