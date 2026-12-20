/**
 * Notifications.jsx - push notification campaigns for the customer app.
 *
 * Compose a message, pick who gets it, then send now or schedule it. Every
 * recipient gets it in the app's inbox; those with notifications on also get a
 * push banner. Feature-gated (`push_notifications`).
 *
 * Rules enforced by the backend (shown here so the admin isn't surprised):
 * no marketing sends 22:00-08:00 IST, at most 2 per person per day, drafts
 * only can be deleted, a campaign can only be sent once.
 * Backend + contract: backend/docs/NOTIFICATIONS_FEATURE_PLAN.md.
 */
import { useEffect, useMemo, useState } from 'react';
import { Clock, Trash2 } from 'lucide-react';
import { useSelector } from 'react-redux';
import { toast } from 'react-toastify';

import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Input } from '../components/common/FormElements';
import { ErrorState } from '../components/common/ErrorState';
import { Dropdown, DropdownDivider, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Pagination } from '../components/common/Pagination';
import { CampaignEditor } from '../components/notifications/CampaignEditor';
import { describeFilters } from '../components/notifications/audienceFilters';
import { inQuietHours, personalise } from '../components/notifications/notificationText';
import { useGetAllSalonsQuery } from '../services/api/salonApi';
import {
  useDeleteCampaignMutation,
  useGetCampaignsQuery,
  usePreviewAudienceMutation,
  useScheduleCampaignMutation,
  useSendCampaignMutation,
  useTestSendCampaignMutation,
  useUnscheduleCampaignMutation,
} from '../services/api/notificationApi';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';

const PAGE_SIZE = 20;

const STATUS = {
  draft: { label: 'Draft', variant: 'default' },
  scheduled: { label: 'Scheduled', variant: 'info' },
  sending: { label: 'Sending…', variant: 'warning' },
  sent: { label: 'Sent', variant: 'success' },
  failed: { label: 'Failed', variant: 'danger' },
};

const FILTERS = [
  { value: '', label: 'All' },
  { value: 'draft', label: 'Drafts' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'sent', label: 'Sent' },
  { value: 'failed', label: 'Failed' },
];

const ACTION_LABEL = {
  home: 'Opens the app',
  offers: 'Opens Offers',
  salon: 'Opens a salon',
  product: 'Opens a product',
  search: 'Opens search',
  url: 'Opens a link',
  booking: 'Opens bookings',
  order: 'Opens an order',
};


const formatWhen = (iso) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })
    : '';

const pad = (n) => String(n).padStart(2, '0');
const toLocalInput = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

function Stats({ campaign }) {
  if (!['sent', 'failed', 'sending'].includes(campaign.status)) return null;
  const { targeted_count: targeted = 0, pushed_count: pushed = 0, opened_count: opened = 0 } = campaign;
  const rate = pushed ? Math.round((opened / pushed) * 100) : 0;
  return (
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600" data-testid="campaign-stats">
      <span>
        <strong className="text-gray-900">{targeted}</strong> in inbox
      </span>
      <span>
        <strong className="text-gray-900">{pushed}</strong> pushed
      </span>
      <span>
        <strong className="text-gray-900">{opened}</strong> opened{pushed ? ` (${rate}%)` : ''}
      </span>
      {campaign.failed_count ? <span className="text-red-600">{campaign.failed_count} push errors</span> : null}
    </div>
  );
}

const Notifications = () => {
  const confirm = useConfirm();
  const adminEmail = useSelector((state) => state.auth?.user?.email) || '';
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');

  // While anything is being sent, poll so the counts and final status appear.
  const [pollMs, setPollMs] = useState(0);
  const { data, isLoading, isError, error, refetch } = useGetCampaignsQuery(
    { page, pageSize: PAGE_SIZE, status: status || undefined },
    { pollingInterval: pollMs },
  );
  const campaigns = useMemo(() => data?.campaigns || [], [data]);
  const anySending = campaigns.some((c) => c.status === 'sending');
  useEffect(() => setPollMs(anySending ? 3000 : 0), [anySending]);

  const { data: salonsData } = useGetAllSalonsQuery({ limit: 200 });
  const salons = useMemo(() => salonsData?.data || [], [salonsData]);
  const salonNameById = useMemo(() => Object.fromEntries(salons.map((s) => [s.id, s.business_name])), [salons]);

  const [sendCampaign, { isLoading: isSending }] = useSendCampaignMutation();
  const [scheduleCampaign, { isLoading: isScheduling }] = useScheduleCampaignMutation();
  const [unscheduleCampaign, { isLoading: isUnscheduling }] = useUnscheduleCampaignMutation();
  const [deleteCampaign, { isLoading: isDeleting }] = useDeleteCampaignMutation();
  const [testSend, { isLoading: isTesting }] = useTestSendCampaignMutation();
  const [previewAudience, { data: confirmStats, isLoading: isCounting, reset: resetCount }] =
    usePreviewAudienceMutation();

  // ---- modals ----
  const [editor, setEditor] = useState({ open: false, campaign: null, seed: null });
  const [confirming, setConfirming] = useState(null); // campaign to send now
  const [scheduling, setScheduling] = useState(null); // { campaign, when }
  const [testing, setTesting] = useState(null); // { campaign, email }

  const quietNow = inQuietHours(new Date());

  const fail = (err, fallback) => toast.error(getApiErrorMessage(err, fallback));

  const openSendConfirm = (campaign) => {
    resetCount();
    setConfirming(campaign);
    previewAudience(campaign.filters || {});
  };

  const handleSend = async () => {
    try {
      await sendCampaign(confirming.id).unwrap();
      toast.success('Sending… the counts update here in a few seconds');
      setConfirming(null);
    } catch (err) {
      fail(err, "Couldn't send the notification");
    }
  };

  const openSchedule = (campaign) => {
    const start = campaign.scheduled_at ? new Date(campaign.scheduled_at) : new Date(Date.now() + 60 * 60 * 1000);
    setScheduling({ campaign, when: toLocalInput(start) });
  };

  const scheduleDate = scheduling?.when ? new Date(scheduling.when) : null;
  const scheduleProblem = !scheduleDate || Number.isNaN(scheduleDate.getTime())
    ? 'Pick a date and time'
    : scheduleDate.getTime() < Date.now() + 60_000
      ? 'Pick a time at least a minute from now'
      : inQuietHours(scheduleDate)
        ? 'That time is in quiet hours (10 PM – 8 AM IST)'
        : null;

  const handleSchedule = async () => {
    if (scheduleProblem) return;
    try {
      await scheduleCampaign({ campaignId: scheduling.campaign.id, scheduledAt: scheduleDate.toISOString() }).unwrap();
      toast.success(`Scheduled for ${formatWhen(scheduleDate.toISOString())} IST`);
      setScheduling(null);
    } catch (err) {
      fail(err, "Couldn't schedule the notification");
    }
  };

  const handleUnschedule = async (campaign) => {
    try {
      await unscheduleCampaign(campaign.id).unwrap();
      toast.success('Moved back to drafts');
    } catch (err) {
      fail(err, "Couldn't unschedule");
    }
  };

  const handleDelete = async (campaign) => {
    const confirmed = await confirm({
      title: 'Delete this draft?',
      message: `"${campaign.title}" will be deleted. This cannot be undone.`,
      confirmLabel: 'Delete draft',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteCampaign(campaign.id).unwrap();
      toast.success('Draft deleted');
    } catch (err) {
      fail(err, "Couldn't delete the draft");
    }
  };

  const handleTest = async () => {
    try {
      const res = await testSend({ campaignId: testing.campaign.id, email: testing.email.trim() }).unwrap();
      toast.success(res?.message || 'Test sent');
      setTesting(null);
    } catch (err) {
      fail(err, "Couldn't send the test");
    }
  };

  const editable = (c) => c.status === 'draft' || c.status === 'scheduled';

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Send messages to customer-app users. Everyone picked gets it in their in-app inbox; people with notifications on also get a push."
        actions={
          <Button onClick={() => setEditor({ open: true, campaign: null, seed: null })}>+ New notification</Button>
        }
      />

      <div className="chip-row" data-scroll-x role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.value || 'all'}
            aria-selected={status === f.value}
            className={`rounded-full px-3 py-1 max-lg:min-h-9 text-sm ${
              status === f.value ? 'bg-orange-500 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
            role="tab"
            type="button"
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading notifications…</div>
        ) : isError && !data ? (
          <ErrorState
            detail={getApiErrorMessage(error)}
            message="Couldn't load notifications"
            onRetry={refetch}
          />
        ) : campaigns.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-gray-500">{status ? 'Nothing here.' : 'No notifications yet.'}</p>
            {!status ? <p className="mt-1 text-sm text-gray-400">Create one to reach your customers.</p> : null}
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {campaigns.map((c) => {
              const s = STATUS[c.status] || { label: c.status, variant: 'default' };
              return (
                <li key={c.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 lg:flex-row lg:items-start lg:p-4" data-testid="campaign-row">
                  {c.image_url ? (
                    <img alt="" className="h-14 w-14 flex-shrink-0 rounded-lg max-lg:hidden border object-cover" src={c.image_url} />
                  ) : null}
                  <div className="min-w-0 flex-1 wrap-anywhere">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-gray-900">{personalise(c.title)}</span>
                      <Badge size="sm" variant={s.variant}>
                        {s.label}
                      </Badge>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-sm text-gray-600">{personalise(c.body)}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {describeFilters(c.filters, salonNameById)} · {ACTION_LABEL[c.action?.type] || 'Opens the app'}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {c.status === 'scheduled' && `Goes out ${formatWhen(c.scheduled_at)} IST`}
                      {c.status === 'sent' && `Sent ${formatWhen(c.sent_at)} IST`}
                      {(c.status === 'draft' || c.status === 'failed') && `Created ${formatWhen(c.created_at)} IST`}
                      {c.status === 'sending' && 'Sending now…'}
                    </p>
                    {c.status === 'failed' && c.last_error ? (
                      <p className="mt-1 text-xs text-red-600">Error: {c.last_error}</p>
                    ) : null}
                    <Stats campaign={c} />
                  </div>
                  <div className="flex items-center gap-1.5 max-lg:*:flex-1 max-lg:*:whitespace-nowrap max-lg:*:px-2 lg:flex-wrap lg:justify-end">
                    {editable(c) ? (
                      <Button onClick={() => setEditor({ open: true, campaign: c, seed: null })} size="sm" variant="outline">
                        Edit
                      </Button>
                    ) : null}
                    {c.status !== 'sending' ? (
                      <Button onClick={() => setTesting({ campaign: c, email: adminEmail })} size="sm" variant="outline">
                        Test
                      </Button>
                    ) : null}
                    {c.status === 'draft' ? (
                        <Button
                          disabled={quietNow}
                          onClick={() => openSendConfirm(c)}
                          size="sm"
                          title={quietNow ? 'Quiet hours: 10 PM – 8 AM IST. Schedule it instead.' : undefined}
                        >
                          Send now
                        </Button>
                    ) : null}
                    {c.status === 'scheduled' ? (
                      <Button disabled={isUnscheduling} onClick={() => handleUnschedule(c)} size="sm" variant="warning">
                        Unschedule
                      </Button>
                    ) : null}
                    {c.status === 'sent' || c.status === 'failed' ? (
                      <Button onClick={() => setEditor({ open: true, campaign: null, seed: c })} size="sm" variant="outline">
                        Duplicate
                      </Button>
                    ) : null}
                    {c.status === 'draft' ? (
                      <div className="max-lg:flex-none! max-lg:px-0!">
                        <Dropdown trigger={<DropdownTrigger label={`Actions for ${c.title}`} />}>
                          <DropdownItem icon={Clock} label="Schedule" onClick={() => openSchedule(c)} />
                          <DropdownDivider />
                          <DropdownItem
                            icon={Trash2}
                            label="Delete"
                            variant="error"
                            disabled={isDeleting}
                            onClick={() => handleDelete(c)}
                          />
                        </Dropdown>
                      </div>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination
          onPageChange={setPage}
          pagination={{ currentPage: page, pageSize: PAGE_SIZE, totalCount: data?.total || 0 }}
        />
      </Card>

      {quietNow ? (
        <p className="text-xs text-gray-500">
          It's quiet hours (10 PM – 8 AM IST): notifications can't be sent right now, but you can schedule them.
        </p>
      ) : null}

      <CampaignEditor
        campaign={editor.campaign}
        isOpen={editor.open}
        onClose={() => setEditor({ open: false, campaign: null, seed: null })}
        salons={salons}
        seed={editor.seed}
      />

      {/* ---- Send now: confirm with the audience count ---- */}
      <Modal
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button disabled={isSending || isCounting || !confirmStats?.matched} onClick={handleSend}>
              {isSending ? 'Sending…' : `Send to ${confirmStats?.matched ?? '…'} customers`}
            </Button>
          </div>
        }
        isOpen={Boolean(confirming)}
        isBusy={isSending}
        onClose={() => setConfirming(null)}
        size="sm"
        title="Send now?"
      >
        {confirming ? (
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              <strong>{personalise(confirming.title)}</strong>
            </p>
            {isCounting || !confirmStats ? (
              <p>Counting recipients…</p>
            ) : confirmStats.matched === 0 ? (
              <p className="text-red-600">No customers match this audience. Edit the filters first.</p>
            ) : (
              <p>
                <strong>{confirmStats.matched}</strong> customers will get it in their inbox, and about{' '}
                <strong>{confirmStats.reachable}</strong> will get a push (fewer if they already had 2 today).
              </p>
            )}
            <p className="text-xs text-gray-500">This can't be undone or sent twice.</p>
          </div>
        ) : null}
      </Modal>

      {/* ---- Schedule ---- */}
      <Modal
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button disabled={isScheduling || Boolean(scheduleProblem)} onClick={handleSchedule}>
              {isScheduling ? 'Scheduling…' : 'Schedule'}
            </Button>
          </div>
        }
        isOpen={Boolean(scheduling)}
        isBusy={isScheduling}
        onClose={() => setScheduling(null)}
        size="sm"
        title="Schedule notification"
      >
        {scheduling ? (
          <div className="space-y-2">
            <Input
              label="Send at (your local time)"
              onChange={(e) => setScheduling((prev) => ({ ...prev, when: e.target.value }))}
              type="datetime-local"
              value={scheduling.when}
            />
            {scheduleProblem ? (
              <p className="text-sm text-red-600">{scheduleProblem}</p>
            ) : (
              <p className="text-sm text-gray-600">Goes out {formatWhen(scheduleDate.toISOString())} IST.</p>
            )}
            <p className="text-xs text-gray-500">Not between 10 PM and 8 AM IST. Up to 90 days ahead.</p>
          </div>
        ) : null}
      </Modal>

      {/* ---- Test send ---- */}
      <Modal
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button disabled={isTesting || !testing?.email?.includes('@')} onClick={handleTest}>
              {isTesting ? 'Sending…' : 'Send test'}
            </Button>
          </div>
        }
        isOpen={Boolean(testing)}
        isBusy={isTesting}
        onClose={() => setTesting(null)}
        size="sm"
        title="Send a test"
      >
        {testing ? (
          <div className="space-y-2">
            <Input
              label="Customer account email"
              onChange={(e) => setTesting((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="you@example.com"
              type="email"
              value={testing.email}
            />
            <p className="text-xs text-gray-500">
              Pushes this notification to that account's phones only. The account must be signed in to the Lubist
              app with notifications on. Nothing goes to the inbox and the campaign isn't marked as sent.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default Notifications;
