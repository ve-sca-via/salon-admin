import { useEffect, useMemo, useState } from 'react';

import { Input, Select, Textarea } from '../common/FormElements';
import { usePreviewAudienceMutation } from '../../services/api/notificationApi';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { toApiFilters } from './audienceFilters';

const GENDERS = [
  { value: 'female', label: 'Women' },
  { value: 'male', label: 'Men' },
  { value: 'other', label: 'Other' },
];

const BOOKING_ACTIVITY = [
  { value: 'any', label: 'Anyone' },
  { value: 'has_booked', label: 'Has booked before' },
  { value: 'never_booked', label: 'Never booked' },
];

/** Searchable checkbox list of salons. */
function SalonMultiSelect({ label, salons, selected, onChange, testId }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return salons.filter((s) => !q || `${s.business_name} ${s.city || ''}`.toLowerCase().includes(q)).slice(0, 50);
  }, [salons, query]);
  const toggle = (id) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div data-testid={testId}>
      <label className="mb-1 block text-sm font-medium text-gray-700">
        {label} {selected.length ? <span className="text-orange-600">({selected.length})</span> : null}
      </label>
      <input
        className="mb-1 w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm"
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search salons…"
        value={query}
      />
      <div className="max-h-32 overflow-y-auto rounded-lg border border-gray-200 p-1">
        {shown.length === 0 ? (
          <p className="p-2 text-xs text-gray-400">No salons match.</p>
        ) : (
          shown.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 max-lg:py-2 text-sm hover:bg-gray-50">
              <input checked={selected.includes(s.id)} onChange={() => toggle(s.id)} type="checkbox" />
              <span className="truncate">{s.business_name}</span>
              {s.city ? <span className="text-xs text-gray-400">{s.city}</span> : null}
            </label>
          ))
        )}
      </div>
    </div>
  );
}

/**
 * Who receives a campaign. All set filters are combined (AND). Shows a live
 * count: `matched` get the in-app inbox entry, `reachable` also get a push
 * (customer-app phone + not opted out of offers).
 */
export function AudienceBuilder({ value, onChange, salons }) {
  const set = (field, v) => onChange({ ...value, [field]: v });
  const [preview, { data: stats, error, isLoading }] = usePreviewAudienceMutation();

  const apiFilters = useMemo(() => toApiFilters(value), [value]);
  const filtersKey = JSON.stringify(apiFilters);

  useEffect(() => {
    const timer = setTimeout(() => preview(JSON.parse(filtersKey)), 500);
    return () => clearTimeout(timer);
  }, [filtersKey, preview]);

  const neverBooked = value.booking_activity === 'never_booked';

  return (
    <div className="space-y-4">
      <div
        aria-live="polite"
        className="flex flex-wrap items-center justify-between gap-x-4 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 sm:px-4 sm:py-3"
        data-testid="audience-count"
      >
        {error ? (
          <span className="text-sm text-red-600">{getApiErrorMessage(error, 'Check the filters')}</span>
        ) : (
          <>
            <span className="text-sm text-gray-700">
              <strong className="text-lg text-gray-900">{isLoading && !stats ? '…' : stats?.matched ?? '…'}</strong>{' '}
              customers match
            </span>
            <span className="text-sm text-gray-600">
              <strong className="text-gray-900">{stats?.reachable ?? '…'}</strong> can get a push now
            </span>
          </>
        )}
      </div>

      <div className="grid grid-cols-2 items-end gap-3 max-sm:*:col-span-2">
        <Input
          label="Cities"
          onChange={(e) => set('cities', e.target.value)}
          placeholder="Lucknow, Delhi"
          value={value.cities}
        />
        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Gender</span>
          <div className="flex gap-3 pt-2">
            {GENDERS.map((g) => (
              <label key={g.value} className="flex items-center gap-1.5 text-sm">
                <input
                  checked={value.genders.includes(g.value)}
                  onChange={() =>
                    set(
                      'genders',
                      value.genders.includes(g.value)
                        ? value.genders.filter((x) => x !== g.value)
                        : [...value.genders, g.value],
                    )
                  }
                  type="checkbox"
                />
                {g.label}
              </label>
            ))}
          </div>
        </div>
        <Input label="Age from" min={13} onChange={(e) => set('age_min', e.target.value)} type="number" value={value.age_min} />
        <Input label="Age to" min={13} onChange={(e) => set('age_max', e.target.value)} type="number" value={value.age_max} />
        <Input
          label="Signed up on or after"
          onChange={(e) => set('signed_up_after', e.target.value)}
          type="date"
          value={value.signed_up_after}
        />
        <Input
          label="Signed up on or before"
          onChange={(e) => set('signed_up_before', e.target.value)}
          type="date"
          value={value.signed_up_before}
        />
        <Select
          label="Booking history"
          onChange={(e) => set('booking_activity', e.target.value)}
          options={BOOKING_ACTIVITY}
          value={value.booking_activity}
        />
        <Input
          disabled={neverBooked}
          label="No booking in the last … days"
          min={1}
          onChange={(e) => set('inactive_days', e.target.value)}
          placeholder="e.g. 30 (win-back)"
          type="number"
          value={neverBooked ? '' : value.inactive_days}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {!neverBooked ? (
          <SalonMultiSelect
            label="Booked at"
            onChange={(ids) => set('booked_salon_ids', ids)}
            salons={salons}
            selected={value.booked_salon_ids}
            testId="booked-salons"
          />
        ) : null}
        <SalonMultiSelect
          label="Favourited"
          onChange={(ids) => set('favorited_salon_ids', ids)}
          salons={salons}
          selected={value.favorited_salon_ids}
          testId="favorited-salons"
        />
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-3">
        <label className="flex items-center gap-2 text-sm">
          <input checked={value.has_cart_items} onChange={(e) => set('has_cart_items', e.target.checked)} type="checkbox" />
          Has services in cart
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            checked={value.has_product_orders}
            onChange={(e) => set('has_product_orders', e.target.checked)}
            type="checkbox"
          />
          Has bought products
        </label>
      </div>

      <Textarea
        label="Only these people (optional)"
        onChange={(e) => set('recipients', e.target.value)}
        placeholder={'asha@example.com\n9876543210'}
        rows={3}
        value={value.recipients}
      />
      <p className="-mt-2 text-xs text-gray-500">
        Emails or 10-digit mobile numbers, one per line. Combined with the filters above.
      </p>
    </div>
  );
}
