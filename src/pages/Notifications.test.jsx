/**
 * Integration tests for the admin Notifications (push campaigns) page.
 *
 * Renders the real page wired to the real RTK Query slices, with the backend
 * mocked by MSW. Covers listing, the send-now confirmation (audience count),
 * quiet hours, creating a draft from the editor, tap-target validation, and
 * deleting a draft. Only `Date` is faked (to pin IST time-of-day); timers stay
 * real so RTK Query and MSW behave normally.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm, withConfirm } from '../test/confirm';
import { notificationApi } from '../services/api/notificationApi';
import { salonApi } from '../services/api/salonApi';
import { productApi } from '../services/api/productApi';
import Notifications from './Notifications';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
import { toast } from 'react-toastify';

const BASE = 'http://localhost:8000/api/v1';
const ADMIN = `${BASE}/notifications/admin`;
const MIDDAY_IST = new Date('2026-11-29T06:30:00Z'); // 12:00 IST
const NIGHT_IST = new Date('2026-11-29T17:00:00Z'); // 22:30 IST

const makeCampaign = (overrides = {}) => ({
  id: 'c1',
  title: 'Hi {first_name}',
  body: 'Offers in {city}',
  image_url: null,
  action: { type: 'offers' },
  filters: { cities: ['Lucknow'] },
  status: 'draft',
  scheduled_at: null,
  sent_at: null,
  created_at: '2026-11-28T06:30:00Z',
  targeted_count: 0,
  pushed_count: 0,
  failed_count: 0,
  opened_count: 0,
  last_error: null,
  ...overrides,
});

let campaigns;
let calls;

function registerHandlers() {
  server.use(
    http.get(`${ADMIN}/campaigns`, () =>
      HttpResponse.json({ success: true, campaigns, total: campaigns.length, page: 1, page_size: 20 }),
    ),
    http.get(`${BASE}/admin/salons`, () =>
      HttpResponse.json({ success: true, data: [{ id: 's1', business_name: 'Glow Studio', city: 'Lucknow' }] }),
    ),
    http.post(`${ADMIN}/audience/preview`, async ({ request }) => {
      calls.push(['preview', await request.json()]);
      return HttpResponse.json({ success: true, matched: 12, reachable: 5 });
    }),
    http.post(`${ADMIN}/campaigns`, async ({ request }) => {
      const body = await request.json();
      calls.push(['create', body]);
      const created = makeCampaign({ id: 'new', ...body });
      campaigns = [created, ...campaigns];
      return HttpResponse.json({ success: true, campaign: created }, { status: 201 });
    }),
    http.post(`${ADMIN}/campaigns/:id/send`, ({ params }) => {
      calls.push(['send', params.id]);
      campaigns = campaigns.map((c) => (c.id === params.id ? { ...c, status: 'sending' } : c));
      return HttpResponse.json({ success: true, campaign: campaigns[0] }, { status: 202 });
    }),
    http.delete(`${ADMIN}/campaigns/:id`, ({ params }) => {
      calls.push(['delete', params.id]);
      campaigns = campaigns.filter((c) => c.id !== params.id);
      return HttpResponse.json({ success: true, message: 'Draft deleted', campaign_id: params.id });
    }),
  );
}

function renderPage() {
  const apis = [notificationApi, salonApi, productApi];
  const store = configureStore({
    reducer: Object.fromEntries(apis.map((a) => [a.reducerPath, a.reducer])),
    middleware: (getDefault) => getDefault().concat(...apis.map((a) => a.middleware)),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter>
        {withConfirm(<Notifications />)}
      </MemoryRouter>
    </Provider>,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(MIDDAY_IST);
  campaigns = [makeCampaign()];
  calls = [];
  vi.clearAllMocks();
  registerHandlers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('campaign list', () => {
  it('shows personalised previews, the audience summary and sent stats', async () => {
    campaigns = [
      makeCampaign(),
      makeCampaign({
        id: 'c2',
        title: 'Weekend deal',
        status: 'sent',
        sent_at: '2026-11-28T06:30:00Z',
        filters: {},
        targeted_count: 40,
        pushed_count: 20,
        opened_count: 5,
      }),
    ];
    renderPage();

    expect(await screen.findByText('Hi Asha')).toBeInTheDocument();
    expect(screen.getByText(/Lucknow · Opens Offers/)).toBeInTheDocument();
    const sentRow = screen.getAllByTestId('campaign-row')[1];
    expect(within(sentRow).getByText('Sent')).toBeInTheDocument();
    expect(within(sentRow).getByTestId('campaign-stats')).toHaveTextContent('40 in inbox20 pushed5 opened (25%)');
    // Sent campaigns can be duplicated, not edited or sent again.
    expect(within(sentRow).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    expect(within(sentRow).queryByRole('button', { name: 'Send now' })).not.toBeInTheDocument();
  });
});

describe('send now', () => {
  it('confirms with the audience count, then sends', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Send now' }));
    const confirm = await screen.findByRole('button', { name: 'Send to 12 customers' });
    expect(screen.getByText(/about/)).toHaveTextContent('5');
    expect(calls).toContainEqual(['preview', { filters: { cities: ['Lucknow'] } }]);

    await user.click(confirm);
    await waitFor(() => expect(calls).toContainEqual(['send', 'c1']));
    expect(toast.success).toHaveBeenCalled();
  });

  it('is disabled during quiet hours', async () => {
    vi.setSystemTime(NIGHT_IST);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Send now' })).toBeDisabled();
    expect(screen.getByText(/It's quiet hours/)).toBeInTheDocument();
  });
});

describe('editor', () => {
  it('saves a new draft with the default tap target and an empty audience', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Hi Asha');

    await user.click(screen.getByRole('button', { name: '+ New notification' }));
    await user.type(screen.getByLabelText('Title'), 'Dullness detected');
    await user.type(screen.getByLabelText('Message'), 'Book a facial today');
    expect(await screen.findByTestId('audience-count')).toHaveTextContent('12 customers match');
    expect(screen.getByTestId('phone-preview')).toHaveTextContent('Dullness detected');

    await user.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(calls).toContainEqual([
        'create',
        { title: 'Dullness detected', body: 'Book a facial today', image_url: null, action: { type: 'home' }, filters: {} },
      ]),
    );
  });

  it('will not save a web link that is not https', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Hi Asha');

    await user.click(screen.getByRole('button', { name: '+ New notification' }));
    await user.type(screen.getByLabelText('Title'), 'T');
    await user.type(screen.getByLabelText('Message'), 'B');
    await user.selectOptions(screen.getByLabelText('Open'), 'url');
    await user.type(screen.getByLabelText('Link'), 'http://example.com');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeDisabled();

    await user.clear(screen.getByLabelText('Link'));
    await user.type(screen.getByLabelText('Link'), 'https://example.com');
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });
});

describe('delete', () => {
  it('deletes a draft after confirming', async () => {
    const user = userEvent.setup();
    renderPage();
    const openDelete = async () => {
      await user.click(screen.getByRole('button', { name: /^Actions for/ }));
      await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    };
    await screen.findByRole('button', { name: /^Actions for/ });
    await openDelete();
    await answerConfirm(user, 'Delete this draft?', 'Cancel');
    expect(calls).toEqual([]);

    await openDelete();
    await answerConfirm(user, 'Delete this draft?', 'Delete draft');
    await waitFor(() => expect(calls).toContainEqual(['delete', 'c1']));
  });
});
