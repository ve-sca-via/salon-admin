import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  ArrowLeft,
  CalendarCheck,
  IndianRupee,
  ShoppingBag,
  Star,
  UserRound,
} from 'lucide-react';
import { useGetSalonOverviewQuery, useUpdateSalonMutation } from '../services/api/salonApi';
import { ActivityFeed } from '../components/common/ActivityFeed';
import { Badge, StatusBadge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card, StatCard } from '../components/common/Card';
import { TONES } from '../config/constants';
import { ErrorState } from '../components/common/ErrorState';
import { Input } from '../components/common/FormElements';
import { PageHeader } from '../components/common/PageHeader';
import { SkeletonStatCard } from '../components/common/Skeleton';
import { Table } from '../components/common/Table';
import { SalonActionsMenu } from '../components/salons/SalonActionsMenu';
import { SalonBasics, SalonDocuments, SalonFacilities, SalonHours } from '../components/salons/SalonDetails';
import { isBuyer, useSalonActions } from '../components/salons/useSalonActions';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate, formatDateTime, formatINR } from '../utils/format';

const number = (value) => value?.toLocaleString('en-IN') ?? '—';

const BOOKING_COLUMNS = [
  { header: 'Booking', mobile: 'title', accessor: 'booking_number', cell: (b) => <span className="font-medium">{b.booking_number}</span> },
  { header: 'Date', accessor: 'booking_date', cell: (b) => formatDate(b.booking_date) },
  { header: 'Customer', accessor: 'customer_name', cell: (b) => b.customer_name || '—' },
  { header: 'Amount', accessor: 'total_amount', cell: (b) => formatINR(b.total_amount) },
  { header: 'Status', mobile: 'corner', accessor: 'status', cell: (b) => <StatusBadge status={b.status} /> },
];

const itemsText = (order) =>
  (order.product_order_items || []).map((item) => `${item.quantity} × ${item.product_name}`).join(', ') || '—';

const ORDER_COLUMNS = [
  { header: 'Order', mobile: 'title', accessor: 'order_number', cell: (o) => <span className="font-medium">{o.order_number}</span> },
  { header: 'Placed', accessor: 'created_at', cell: (o) => formatDate(o.created_at) },
  { header: 'Items', mobile: 'wide', accessor: 'items', maxWidth: 'clamp(9rem, 20vw, 24rem)', title: itemsText, cell: itemsText },
  { header: 'Total', accessor: 'total_amount', cell: (o) => formatINR(o.total_amount) },
  { header: 'Status', mobile: 'corner', accessor: 'status', cell: (o) => <StatusBadge status={o.status} /> },
];

/** The RM as a link to their page. */
const RmLink = ({ rm }) => (
  <Link to={`/rm-management/${rm.id}`} className="group flex min-h-11 items-center gap-3 rounded-lg p-2 hover:bg-amber-50">
    <span className={`rounded-full p-2 ${TONES.amber}`}>
      <UserRound className="h-4 w-4" aria-hidden />
    </span>
    <span className="min-w-0">
      <span className="block font-medium text-gray-900 wrap-anywhere group-hover:underline">
        {rm.profiles?.full_name || 'Unnamed RM'}
      </span>
      <span className="block text-xs text-gray-500">{rm.employee_id || 'Relationship manager'}</span>
    </span>
  </Link>
);

/** Dated steps from request to live, oldest first; steps without a date are left out. */
const Timeline = ({ steps }) => (
  <ol className="space-y-3 border-l-2 border-violet-100 pl-4">
    {steps.filter(([, when]) => when).map(([label, when]) => (
      <li key={label} className="relative">
        <span className="absolute -left-[1.4rem] top-1.5 h-2.5 w-2.5 rounded-full bg-violet-500" aria-hidden />
        <p className="text-sm font-medium text-gray-900">{label}</p>
        <p className="text-xs text-gray-500">{formatDateTime(when)}</p>
      </li>
    ))}
  </ol>
);

const Onboarding = ({ salon, onboarding }) => {
  const submitter = onboarding?.rm;
  const current = salon.rm_profiles;
  return (
    <Card title="Onboarding">
      {submitter ? (
        <div className="space-y-1">
          <p className="text-sm text-gray-600">Onboarded by</p>
          <RmLink rm={submitter} />
          {current && current.id !== submitter.id && (
            <>
              <p className="pt-2 text-sm text-gray-600">Now looked after by</p>
              <RmLink rm={current} />
            </>
          )}
        </div>
      ) : (
        <p className="text-sm text-gray-600">Self-registered, no RM.</p>
      )}
      <div className="mt-4">
        <Timeline
          steps={[
            ['Request submitted', onboarding?.submitted_at || onboarding?.created_at],
            ['Request approved', onboarding?.reviewed_at],
            ['Account created', salon.created_at],
            ['Verified', salon.verified_at],
          ]}
        />
      </div>
    </Card>
  );
};

const RegistrationFee = ({ salon }) => {
  const saved = salon.custom_registration_fee_amount;
  const [fee, setFee] = useState(saved === null || saved === undefined ? '' : String(saved));
  const [updateSalon, { isLoading }] = useUpdateSalonMutation();

  const save = async () => {
    try {
      const value = fee === '' ? null : Number(fee);
      await updateSalon({ salonId: salon.id, data: { custom_registration_fee_amount: value } }).unwrap();
      toast.success(
        value === null
          ? 'Custom fee cleared - this account now uses the default registration fee'
          : `Custom registration fee set to ${formatINR(value)}`
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update custom fee'));
    }
  };

  return (
    <Card title="Registration fee">
      <StatusBadge
        status={salon.registration_fee_paid ? 'paid' : 'unpaid'}
        label={salon.registration_fee_paid ? 'Registration fee paid' : 'Registration fee unpaid'}
      />
      <div className="mt-4 flex items-end gap-2">
        <Input
          label="Custom fee (₹)"
          type="number"
          min="0"
          step="0.01"
          value={fee}
          onChange={(e) => setFee(e.target.value)}
          placeholder={`Default (${isBuyer(salon) ? 'regular buyer' : 'vendor'} fee)`}
          disabled={salon.registration_fee_paid}
          aria-describedby="custom-fee-help"
        />
        <Button variant="outline" onClick={save} disabled={isLoading || salon.registration_fee_paid}>
          {isLoading ? 'Saving...' : 'Save'}
        </Button>
      </div>
      <p id="custom-fee-help" className="mt-1 text-xs text-gray-600">
        {salon.registration_fee_paid
          ? 'The fee is already paid, so it can no longer be changed.'
          : 'Leave blank to use the platform default. Enter 0 to waive the fee for this account.'}
      </p>
    </Card>
  );
};

const ACTIVITY_SHOWN = 8;

const Activity = ({ activity }) => {
  const [showAll, setShowAll] = useState(false);
  return (
    <Card title="Activity" className="min-w-0 xl:col-start-3">
      <ActivityFeed activities={activity} limit={showAll ? undefined : ACTIVITY_SHOWN} />
      {!showAll && activity.length > ACTIVITY_SHOWN && (
        <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setShowAll(true)}>
          Show all activity
        </Button>
      )}
    </Card>
  );
};

const SalonDetail = () => {
  const { salonId } = useParams();
  const { data, isLoading, error, refetch } = useGetSalonOverviewQuery(salonId);
  const actions = useSalonActions();

  const back = (
    <Link to="/salons" className="inline-flex min-h-9 items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Salons
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-4 lg:space-y-6">
        {back}
        <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4">
          {[1, 2, 3, 4].map((i) => <SkeletonStatCard key={i} />)}
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4">
        {back}
        <Card>
          <ErrorState detail={getApiErrorMessage(error)} onRetry={error?.status === 404 ? undefined : refetch} />
        </Card>
      </div>
    );
  }

  const { salon, onboarding, stats, bookings, product_orders: orders, activity } = data;
  const buyer = isBuyer(salon);
  // The request holds the owner's details and documents the salon row does not.
  const details = { ...onboarding, ...salon, documents: onboarding?.documents };

  return (
    <div className="space-y-4 lg:space-y-6">
      {back}
      <PageHeader
        title={salon.business_name}
        subtitle={[salon.city, salon.state].filter(Boolean).join(', ')}
        actions={<SalonActionsMenu salon={salon} actions={actions} />}
      />
      <div className="flex flex-wrap gap-2">
        {buyer && <Badge variant="info">Business buyer</Badge>}
        <StatusBadge status={salon.is_active ? 'active' : 'inactive'} />
        <StatusBadge status={salon.is_verified ? 'verified' : 'not_verified'} />
        <StatusBadge status={salon.registration_fee_paid ? 'paid' : 'unpaid'} label={salon.registration_fee_paid ? 'Fee paid' : 'Fee unpaid'} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4">
        {!buyer && (
          <>
            <StatCard
              title="Bookings"
              value={number(stats.total_bookings)}
              caption={`${number(stats.completed_bookings)} completed · ${number(stats.cancelled_bookings)} cancelled`}
              icon={CalendarCheck}
              tone="blue"
            />
            <StatCard title="Booking value" value={formatINR(stats.booking_value)} caption="Confirmed and completed" icon={IndianRupee} tone="emerald" />
            <StatCard
              title="Rating"
              value={salon.total_reviews ? Number(salon.average_rating).toFixed(1) : '—'}
              caption={`${number(salon.total_reviews || 0)} reviews`}
              icon={Star}
              tone="amber"
            />
          </>
        )}
        <StatCard
          title="Products bought"
          value={formatINR(stats.product_spend)}
          caption={`${number(stats.product_orders)} paid orders`}
          icon={ShoppingBag}
          tone="pink"
          className={buyer ? 'col-span-2 lg:col-span-1' : ''}
        />
      </div>

      {/* Phones: onboarding first, then the lists and details, then activity. Wide: activity sits under onboarding. */}
      <div className="grid gap-4 lg:gap-6 xl:grid-cols-3 xl:grid-rows-[auto_1fr] xl:items-start">
        <div className="min-w-0 space-y-4 lg:space-y-6 xl:col-start-3">
          <Onboarding salon={salon} onboarding={onboarding} />
          <RegistrationFee key={salon.custom_registration_fee_amount ?? ''} salon={salon} />
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-6 xl:col-span-2 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          {!buyer && (
            <Card title="Recent bookings" subtitle="The latest 20" flush>
              <Table columns={BOOKING_COLUMNS} data={bookings} emptyText="No bookings yet" />
            </Card>
          )}
          <Card title="Product orders" subtitle="Everything the owner has ordered from the shop" flush>
            <Table columns={ORDER_COLUMNS} data={orders} emptyText="No product orders yet" />
          </Card>
          <Card title="Details">
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-6 lg:[&>:first-child]:col-span-2">
              <SalonBasics salon={details} />
              <SalonDocuments salon={details} agreement={salon.agreement_document_url} />
              <SalonHours hours={salon.business_hours || onboarding?.documents?.business_hours} />
              <SalonFacilities facilities={salon.facilities || onboarding?.documents?.facilities} />
            </div>
          </Card>
        </div>

        <Activity activity={activity} />
      </div>
    </div>
  );
};

export default SalonDetail;
