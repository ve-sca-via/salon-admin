import { Link } from 'react-router-dom';
import { Building2, CalendarDays, ChevronRight, IndianRupee } from 'lucide-react';
import { useGetDashboardStatsQuery, useGetRecentActivityQuery } from '../services/api/adminApi';
import { useGetPartnerRequestsQuery } from '../services/api/partnerApi';
import { useGetAllProductOrdersQuery } from '../services/api/productOrderApi';
import { ActivityFeed } from '../components/common/ActivityFeed';
import { Button } from '../components/common/Button';
import { Card, StatCard } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { PageHeader } from '../components/common/PageHeader';
import { SkeletonStatCard } from '../components/common/Skeleton';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { IST, formatINR } from '../utils/format';
import { REFUND_NEEDED, isRefundOwed } from '../utils/orderStatus';

const ACTIVITY_ROWS = 5;

const number = (value) => value?.toLocaleString('en-IN') ?? '—';

/** One thing to do. The whole line is the link, except the retry button. */
const AttentionRow = ({ label, count, to, isUrgent, isLoading, hasFailed, onRetry }) => (
  <li className="flex items-center gap-2 lg:px-3">
    <Link
      to={to}
      className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg px-1 text-sm hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-blue-500 ${
        count === 0 ? 'text-gray-500' : 'font-medium text-gray-900'
      }`}
    >
      <span className="min-w-0 flex-1">{label}</span>
      {isLoading ? (
        <span className="h-5 w-8 animate-pulse rounded bg-gray-200" aria-label="Loading" />
      ) : (
        <span className={`text-base ${count > 0 ? 'font-bold' : ''} ${isUrgent && count > 0 ? 'text-red-700' : ''}`}>
          {number(count)}
        </span>
      )}
      <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" aria-hidden />
    </Link>
    {hasFailed && (
      <Button size="sm" variant="outline" onClick={() => onRetry()} aria-label={`Try again: ${label}`}>
        Try again
      </Button>
    )}
  </li>
);

const NeedsAttention = ({ stats }) => {
  const orders = useGetAllProductOrdersQuery();
  const partners = useGetPartnerRequestsQuery({ status: 'new', skip: 0, limit: 1 });

  // Each source loads and fails on its own. A count that is missing stays
  // undefined and shows as "—", never as 0.
  const row = (label, to, query, countOf, isUrgent = false) => ({
    label,
    to,
    isUrgent,
    count: query.data && countOf(query.data),
    isLoading: query.isLoading,
    hasFailed: Boolean(query.error && !query.data),
    onRetry: query.refetch,
  });
  const rows = [
    row('Salon requests to review', '/pending-salons', stats, (data) => data.pending_requests),
    row('Orders to ship', '/product-orders?status=paid', orders, (data) => data.filter((o) => o.status === 'paid').length),
    row('Refunds owed', `/product-orders?status=${REFUND_NEEDED}`, orders, (data) => data.filter(isRefundOwed).length, true),
    row('Registration payments pending', '/salons?tab=needs_payment', stats, (data) => data.pending_payment_salons),
    row('New partner requests', '/partner-requests?status=new', partners, (data) => data.total),
  ];

  if (rows.every((r) => r.count === 0)) {
    return <p className="py-3 text-sm text-gray-600">Nothing needs your attention.</p>;
  }

  // Sorted once everything is in, so rows do not move while being read.
  const rank = ({ count }) => (count > 0 ? 0 : count === 0 ? 2 : 1);
  const sorted = rows.some((r) => r.isLoading) ? rows : [...rows].sort((a, b) => rank(a) - rank(b));

  return (
    <ul className="-my-1 divide-y divide-gray-100 lg:-mx-3">
      {sorted.map((r) => (
        <AttentionRow key={r.label} {...r} />
      ))}
    </ul>
  );
};

const KeyNumbers = ({ stats: { data, isLoading, error, refetch } }) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
        {[1, 2, 3].map((i) => (
          <SkeletonStatCard key={i} />
        ))}
      </div>
    );
  }
  if (!data) {
    return (
      <Card>
        <ErrorState detail={getApiErrorMessage(error)} onRetry={refetch} />
      </Card>
    );
  }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: IST });
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
        <StatCard
          title="Today's bookings"
          value={number(data.today_bookings)}
          to={`/appointments?date_from=${today}&date_to=${today}`}
          icon={CalendarDays}
        />
        <StatCard
          title="This month's revenue"
          value={formatINR(data.this_month_revenue)}
          caption={`All time ${formatINR(data.total_revenue)}`}
          icon={IndianRupee}
          className="max-lg:order-last max-lg:col-span-2"
        />
        <StatCard
          title="Active salons"
          value={`${number(data.active_salons)} of ${number(data.total_salons)}`}
          to="/salons"
          icon={Building2}
        />
      </div>
      <p className="text-sm text-gray-500">
        <Link to="/appointments" className="inline-block hover:underline max-lg:py-2">
          {number(data.total_bookings)} bookings in total
        </Link>
        {' · '}
        <Link to="/rm-management" className="inline-block hover:underline max-lg:py-2">
          {number(data.total_rms)} active RMs
        </Link>
      </p>
    </div>
  );
};

export const Dashboard = () => {
  const stats = useGetDashboardStatsQuery();
  const activity = useGetRecentActivityQuery({ limit: 100 });

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Dashboard" />

      <Card title="Needs attention">
        <NeedsAttention stats={stats} />
      </Card>

      <KeyNumbers stats={stats} />

      <Card
        title="Recent activity"
        actions={
          <Link to="/activity" className="p-2 text-sm font-medium text-blue-600 hover:underline">
            View all
          </Link>
        }
      >
        <ActivityFeed
          activities={activity.data?.data}
          limit={ACTIVITY_ROWS}
          isLoading={activity.isLoading}
          error={activity.data ? undefined : activity.error}
          onRetry={activity.refetch}
        />
      </Card>
    </div>
  );
};
