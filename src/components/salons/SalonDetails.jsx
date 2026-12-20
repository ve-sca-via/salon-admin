import { DetailList, DetailSection, EmailLink, PhoneLink } from '../common/DetailList';
import { AgreementButton } from './AgreementButton';

/** Sections shared by the pending-request review and the salon dialog. */

const LINK = 'text-blue-700 hover:underline max-lg:inline-flex max-lg:min-h-8 max-lg:items-center';

const toLabel = (key) =>
  key
    .replace(/^facility_/, '')
    .split('_')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

const isBlank = (value) =>
  value === null ||
  value === undefined ||
  (typeof value === 'string' && !value.trim()) ||
  (typeof value === 'object' && Object.keys(value).length === 0);

const MapLink = ({ latitude, longitude }) => (
  <span className="flex flex-wrap items-center gap-x-3">
    {Number(latitude).toFixed(6)}, {Number(longitude).toFixed(6)}
    <a
      href={`https://www.google.com/maps?q=${latitude},${longitude}`}
      target="_blank"
      rel="noopener noreferrer"
      className={LINK}
    >
      View on map
    </a>
  </span>
);

/** `extraRows` and `contactRows` are the facts only one of the two dialogs has. */
export const SalonBasics = ({ salon, extraRows = [], contactRows = [], noEmailText }) => {
  const place = `${[salon.city, salon.state].filter(Boolean).join(', ')} ${salon.pincode || ''}`.trim();
  // `business_address` often repeats the address lines.
  const fullAddress = salon.business_address || '';
  const address = [salon.address_line1, salon.address_line2]
    .filter((line) => line && !fullAddress.includes(line))
    .concat(fullAddress || [])
    .join(', ');
  const email = salon.owner_email || salon.email;
  const phone = salon.owner_phone || salon.phone;

  return (
    <DetailSection title="Basic information">
      <DetailList
        rows={[
          ['Business name', salon.business_name],
          ['Business type', salon.business_type && toLabel(salon.business_type)],
          ...extraRows,
          ['Owner name', salon.owner_name || salon.profiles?.full_name],
          ['Owner email', email ? <EmailLink email={email} /> : noEmailText],
          ['Owner phone', phone && <PhoneLink phone={phone} />],
          ...contactRows,
          ['Location', place],
          salon.latitude &&
            salon.longitude && [
              'Coordinates',
              <MapLink key="map" latitude={salon.latitude} longitude={salon.longitude} />,
              { wide: true },
            ],
          ['Address', address || place, { wide: true }],
        ]}
      />
    </DetailSection>
  );
};

/** Tax numbers, the licence and the signed agreement. */
export const SalonDocuments = ({ salon, agreement }) => {
  const rows = [
    salon.gst_number && ['GST number', salon.gst_number],
    salon.pan_number && ['PAN number', salon.pan_number],
    salon.business_license && [
      'Business license',
      <a key="license" href={salon.business_license} target="_blank" rel="noopener noreferrer" className={LINK}>
        View document
      </a>,
    ],
    agreement && ['Agreement', <AgreementButton key="agreement" document={agreement} />],
  ].filter(Boolean);
  if (rows.length === 0) return null;

  return (
    <DetailSection title="Legal and documents">
      <DetailList rows={rows} />
    </DetailSection>
  );
};

export const SalonHours = ({ hours }) => {
  if (isBlank(hours)) return null;
  return (
    <DetailSection title="Business hours">
      <DetailList rows={Object.entries(hours).map(([day, time]) => [toLabel(day), <FieldValue key={day} value={time} />])} />
    </DetailSection>
  );
};

export const SalonFacilities = ({ facilities }) => {
  const available = Object.keys(facilities || {}).filter((key) => facilities[key]);
  if (available.length === 0) return null;
  return (
    <DetailSection title="Facilities">
      <ul className="flex flex-wrap gap-2 rounded-lg bg-gray-50 p-3 sm:p-4">
        {available.map((key) => (
          <li key={key} className="rounded-full border border-gray-200 bg-white px-3 py-1 text-sm text-gray-800">
            {toLabel(key)}
          </li>
        ))}
      </ul>
    </DetailSection>
  );
};

const FieldValue = ({ value }) => {
  if (isBlank(value)) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item !== 'object')) return value.join(', ');
    return (
      <ol className="space-y-2">
        {value.map((item, index) => (
          <li key={index} className="border-l-2 border-gray-200 pl-3">
            <FieldValue value={item} />
          </li>
        ))}
      </ol>
    );
  }
  if (typeof value === 'object') {
    return (
      <dl className="space-y-1">
        {Object.entries(value).map(([key, item]) => (
          <div key={key} className="flex flex-wrap gap-x-2">
            <dt className="font-normal text-gray-600">{toLabel(key)}:</dt>
            <dd className="min-w-0">
              <FieldValue value={item} />
            </dd>
          </div>
        ))}
      </dl>
    );
  }
  if (/^https?:\/\//.test(value)) {
    return (
      <a href={value} target="_blank" rel="noopener noreferrer" className={LINK}>
        View document
      </a>
    );
  }
  return String(value);
};

/** Whatever else was submitted, as label/value rows. `knownKeys` are shown elsewhere in the dialog. */
export const SubmittedFields = ({ fields, knownKeys }) => {
  const rows = Object.entries(fields || {}).filter(([key, value]) => !knownKeys.includes(key) && !isBlank(value));
  if (rows.length === 0) return null;
  return (
    <DetailSection title="Other submitted details">
      <DetailList rows={rows.map(([key, value]) => [toLabel(key), <FieldValue key={key} value={value} />, { wide: true }])} />
    </DetailSection>
  );
};
