import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, FileText, Store, Trophy } from 'lucide-react';
import { useGetRMOverviewQuery } from '../services/api/userApi';
import { Badge, StatusBadge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card, StatCard } from '../components/common/Card';
import { DetailList, EmailLink, PhoneLink } from '../components/common/DetailList';
import { ErrorState } from '../components/common/ErrorState';
import { PageHeader } from '../components/common/PageHeader';
import { SkeletonStatCard } from '../components/common/Skeleton';
import { Table } from '../components/common/Table';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate, formatDateTime } from '../utils/format';

const number = (value) => value?.toLocaleString('en-IN') ?? '—';
const SALON_LINK = 'font-medium text-violet-700 hover:underline max-lg:inline-flex max-lg:min-h-8 max-lg:items-center';

const SalonName = ({ id, name }) =>
  id ? <Link to={`/salons/${id}`} className={SALON_LINK}>{name}</Link> : <span className="font-medium">{name}</span>;

const TypeBadge = ({ type }) =>
  type === 'regular_buyer' ? <Badge variant="info" size="sm">Business buyer</Badge> : null;

const REQUEST_COLUMNS = [
  {
    header: 'Business',
    mobile: 'title',
    accessor: 'business_name',
    cell: (r) => (
      <div className="flex flex-wrap items-center gap-2">
        <SalonName id={r.salon_id} name={r.business_name} />
        <TypeBadge type={r.request_type} />
      </div>
    ),
  },
  { header: 'City', accessor: 'city', cell: (r) => r.city || '—' },
  { header: 'Submitted', accessor: 'submitted_at', cell: (r) => formatDate(r.submitted_at || r.created_at) },
  { header: 'Decided', accessor: 'reviewed_at', cell: (r) => formatDate(r.reviewed_at) },
  { header: 'Status', mobile: 'corner', accessor: 'status', cell: (r) => <StatusBadge status={r.status} /> },
];

const SALON_COLUMNS = [
  {
    header: 'Salon',
    mobile: 'title',
    accessor: 'business_name',
    cell: (s) => (
      <div className="flex flex-wrap items-center gap-2">
        <SalonName id={s.id} name={s.business_name} />
        <TypeBadge type={s.salon_type} />
      </div>
    ),
  },
  { header: 'City', accessor: 'city', cell: (s) => [s.city, s.state].filter(Boolean).join(', ') || '—' },
  {
    header: 'Status',
    accessor: 'status',
    cell: (s) => (
      <div className="flex flex-wrap gap-1">
        <StatusBadge size="sm" status={s.is_active ? 'active' : 'inactive'} />
        <StatusBadge size="sm" status={s.is_verified ? 'verified' : 'not_verified'} />
        <StatusBadge size="sm" status={s.registration_fee_paid ? 'paid' : 'unpaid'} />
      </div>
    ),
  },
  { header: 'Since', accessor: 'created_at', cell: (s) => formatDate(s.created_at) },
];

const HISTORY_SHOWN = 8;

const ScoreHistory = ({ entries }) => {
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) return <p className="text-sm text-gray-600">No points yet.</p>;
  return (
    <>
      <ul className="divide-y divide-gray-100">
        {entries.slice(0, showAll ? undefined : HISTORY_SHOWN).map((entry) => (
          <li key={entry.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-900 wrap-anywhere">{entry.description || entry.action}</p>
              <p className="text-xs text-gray-500">{formatDateTime(entry.created_at)}</p>
            </div>
            <span className={`shrink-0 font-bold ${entry.points >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {entry.points > 0 ? '+' : ''}{entry.points}
            </span>
          </li>
        ))}
      </ul>
      {!showAll && entries.length > HISTORY_SHOWN && (
        <Button size="sm" variant="outline" className="mt-3 w-full" onClick={() => setShowAll(true)}>
          Show all {entries.length}
        </Button>
      )}
    </>
  );
};

const RMDetail = () => {
  const { rmId } = useParams();
  const { data, isLoading, error, refetch } = useGetRMOverviewQuery(rmId);

  const back = (
    <Link to="/rm-management" className="inline-flex min-h-9 items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Relationship managers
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

  const { rm, salons, requests, score_history: history } = data;
  const profile = rm.profiles || {};
  const isActive = profile.is_active ?? true;
  const decided = requests.filter((r) => r.status === 'approved' || r.status === 'rejected');
  const approved = requests.filter((r) => r.status === 'approved').length;
  const pending = requests.filter((r) => r.status === 'pending').length;
  const live = salons.filter((s) => s.is_active && s.is_verified && s.registration_fee_paid).length;
  const territories = [].concat(rm.assigned_territories || []);

  return (
    <div className="space-y-4 lg:space-y-6">
      {back}
      <PageHeader
        title={profile.full_name || 'Unnamed RM'}
        subtitle={rm.employee_id || 'No employee ID'}
      />
      <StatusBadge status={isActive ? 'active' : 'inactive'} />

      <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4 lg:gap-4">
        <StatCard title="Score" value={`${number(rm.performance_score || 0)} pts`} icon={Trophy} tone="amber" />
        <StatCard
          title="Submitted"
          value={number(requests.length)}
          caption={`${number(pending)} waiting for review`}
          icon={FileText}
          tone="blue"
        />
        <StatCard
          title="Approved"
          value={number(approved)}
          caption={decided.length ? `${Math.round((approved / decided.length) * 100)}% of decided` : 'None decided yet'}
          icon={CheckCircle2}
          tone="emerald"
        />
        <StatCard
          title="Live salons"
          value={number(live)}
          caption={`of ${number(salons.length)} looked after`}
          icon={Store}
          tone="violet"
        />
      </div>

      <div className="grid gap-4 lg:gap-6 xl:grid-cols-3 xl:items-start">
        <div className="min-w-0 space-y-4 lg:space-y-6 xl:col-span-2">
          <Card title="Onboarding requests" subtitle="Everything this RM submitted; approved ones link to the salon" flush>
            <Table columns={REQUEST_COLUMNS} data={requests} emptyText="No requests submitted yet" />
          </Card>
          <Card title="Salons looked after" subtitle="Assigned to this RM now, including ones moved from another RM" flush>
            <Table columns={SALON_COLUMNS} data={salons} emptyText="No salons assigned" />
          </Card>
        </div>

        <div className="min-w-0 space-y-4 lg:space-y-6">
          <Card title="Profile">
            <DetailList
              rows={[
                ['Email', <EmailLink key="email" email={profile.email} />, { wide: true }],
                ['Phone', <PhoneLink key="phone" phone={profile.phone} />],
                ['Joined', formatDate(rm.joining_date || profile.created_at)],
                ['Territories', territories.length ? territories.join(', ') : 'None assigned', { wide: true }],
                ['Manager notes', rm.manager_notes, { wide: true }],
              ]}
            />
          </Card>
          <Card title="Score history">
            <ScoreHistory entries={history} />
          </Card>
        </div>
      </div>
    </div>
  );
};

export default RMDetail;
