import { Link } from 'react-router-dom';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Building2, CalendarDays, ChevronRight, IndianRupee, LayoutDashboard, ShoppingBag, Store, UsersRound } from 'lucide-react';
import {
  useGetDashboardStatsQuery,
  useGetDashboardTrendsQuery,
  useGetRecentActivityQuery,
} from '../services/api/adminApi';
import { useGetPartnerRequestsQuery } from '../services/api/partnerApi';
import { useGetAllProductOrdersQuery } from '../services/api/productOrderApi';
import { ActivityFeed } from '../components/common/ActivityFeed';
import { Button } from '../components/common/Button';
import { Card, StatCard } from '../components/common/Card';
import { ErrorState } from '../components/common/ErrorState';
import { PageHeader } from '../components/common/PageHeader';
import { SkeletonStatCard } from '../components/common/Skeleton';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { IST, formatDate, formatINR } from '../utils/format';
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

const sum = (days, field) => days?.reduce((total, day) => total + day[field], 0);

const KeyNumbers = ({ stats: { data, isLoading, error, refetch }, trends }) => {
  if (isLoading) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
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
    <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3 lg:gap-4">
      <StatCard
        title="Today's bookings"
        value={number(data.today_bookings)}
        caption={`${number(data.total_bookings)} in total`}
        to={`/appointments?date_from=${today}&date_to=${today}`}
        icon={CalendarDays}
        tone="blue"
      />
      <StatCard
        title="This month's revenue"
        value={formatINR(data.this_month_revenue)}
        caption={`All time ${formatINR(data.total_revenue)}`}
        icon={IndianRupee}
        tone="emerald"
      />
      <StatCard
        title="Active salons"
        value={`${number(data.active_salons)} of ${number(data.total_salons)}`}
        to="/salons"
        icon={Building2}
        tone="violet"
      />
      <StatCard title="Active RMs" value={number(data.total_rms)} to="/rm-management" icon={UsersRound} tone="amber" />
      <StatCard
        title="New salons"
        value={number(sum(trends, 'new_salons'))}
        caption="Last 30 days"
        to="/salons"
        icon={Store}
        tone="violet"
      />
      <StatCard
        title="Product orders"
        value={number(sum(trends, 'product_orders'))}
        caption="Paid, last 30 days"
        to="/product-orders"
        icon={ShoppingBag}
        tone="pink"
      />
    </div>
  );
};

const AXIS = { fontSize: 12, fill: '#6b7280' };
const dayLabel = (date) => formatDate(date).replace(/ \d{4}$/, '');
const compactINR = (value) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', notation: 'compact', maximumFractionDigits: 1 }).format(value);

/** One measure per chart: bookings and revenue have different scales, so never one shared axis. */
const TrendChart = ({ title, total, children }) => (
  <figure className="min-w-0">
    <figcaption className="mb-2 flex items-baseline justify-between gap-2">
      <span className="text-sm font-medium text-gray-700">{title}</span>
      <span className="text-sm font-semibold text-gray-900">{total}</span>
    </figcaption>
    <div className="h-48 lg:h-56">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  </figure>
);

const Trends = ({ days, isLoading, error, onRetry }) => {
  if (isLoading) return <div className="h-48 animate-pulse rounded-lg bg-gray-100 lg:h-56" />;
  if (!days) return <ErrorState detail={getApiErrorMessage(error)} onRetry={onRetry} />;

  const xAxis = <XAxis dataKey="date" tickFormatter={dayLabel} tick={AXIS} axisLine={false} tickLine={false} minTickGap={28} />;
  const grid = <CartesianGrid vertical={false} stroke="#f3f4f6" />;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <TrendChart title="Bookings per day" total={`${number(sum(days, 'bookings'))} total`}>
        <BarChart data={days} margin={{ top: 4, right: 4, left: -16, bottom: 0 }}>
          {grid}
          {xAxis}
          <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: '#eff6ff' }} labelFormatter={formatDate} formatter={(value) => [number(value), 'Bookings']} />
          <Bar dataKey="bookings" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={16} isAnimationActive={false} />
        </BarChart>
      </TrendChart>
      <TrendChart title="Revenue per day" total={formatINR(sum(days, 'revenue'))}>
        <AreaChart data={days} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
          {grid}
          {xAxis}
          <YAxis tickFormatter={compactINR} tick={AXIS} axisLine={false} tickLine={false} width={56} />
          <Tooltip labelFormatter={formatDate} formatter={(value) => [formatINR(value), 'Revenue']} />
          <Area dataKey="revenue" type="monotone" stroke="#059669" strokeWidth={2} fill="#d1fae5" fillOpacity={0.6} isAnimationActive={false} />
        </AreaChart>
      </TrendChart>
    </div>
  );
};

export const Dashboard = () => {
  const stats = useGetDashboardStatsQuery();
  const activity = useGetRecentActivityQuery({ limit: 100 });
  const trends = useGetDashboardTrendsQuery(30);

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Dashboard" icon={LayoutDashboard} tone="blue" />

      <Card title="Needs attention">
        <NeedsAttention stats={stats} />
      </Card>

      <KeyNumbers stats={stats} trends={trends.data} />

      <Card title="Last 30 days">
        <Trends days={trends.data} isLoading={trends.isLoading} error={trends.error} onRetry={trends.refetch} />
      </Card>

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
