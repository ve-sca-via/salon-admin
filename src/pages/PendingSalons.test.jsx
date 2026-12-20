import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm } from '../test/confirm';
import { renderPage } from '../test/renderPage';
import { salonApi } from '../services/api/salonApi';
import { PendingSalons } from './PendingSalons';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), warn: vi.fn() },
}));

const REQUESTS = 'http://localhost:8000/api/v1/admin/vendor-requests';
const request = (i) => ({
  id: `r${i}`,
  business_name: `Request ${i}`,
  business_type: 'salon',
  request_type: 'salon',
  owner_name: 'Asha',
  owner_email: 'asha@example.com',
  city: 'Delhi',
  state: 'Delhi',
  created_at: '2026-12-01T00:00:00Z',
});

let requests;
beforeEach(() => {
  vi.clearAllMocks();
  requests = [request(0)];
  server.use(
    http.get(REQUESTS, ({ request: req }) => {
      const params = new URL(req.url).searchParams;
      const offset = Number(params.get('offset'));
      return HttpResponse.json({ data: requests.slice(offset, offset + Number(params.get('limit'))) });
    })
  );
});

describe('PendingSalons', () => {
  it('says "All caught up!" only once an empty list has loaded', async () => {
    requests = [];
    renderPage(<PendingSalons />, [salonApi]);
    expect(screen.queryByText('All caught up!')).toBeNull();
    expect(await screen.findByText('All caught up!')).toBeInTheDocument();
  });

  it('shows an error, never "All caught up!", when loading fails', async () => {
    server.use(http.get(REQUESTS, () => HttpResponse.json({ detail: 'boom' }, { status: 500 })));
    renderPage(<PendingSalons />, [salonApi]);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('All caught up!')).toBeNull();
  });

  it('goes back a page when the last page has become empty', async () => {
    const user = userEvent.setup();
    requests = Array.from({ length: 60 }, (_, i) => request(i));
    renderPage(<PendingSalons />, [salonApi]);
    await screen.findByText('Request 0');
    requests = requests.slice(0, 5);
    await user.click(screen.getAllByRole('button', { name: /next/i })[0]);
    expect(await screen.findByText('Request 0')).toBeInTheDocument();
    expect(screen.queryByText('All caught up!')).toBeNull();
  });

  it('approves only after showing who is approved and the fee', async () => {
    const user = userEvent.setup();
    const approvals = [];
    server.use(
      http.post(`${REQUESTS}/:id/approve`, async ({ request: req }) => {
        approvals.push(await req.json());
        return HttpResponse.json({ data: {} });
      })
    );
    renderPage(<PendingSalons />, [salonApi]);
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('button', { name: 'Approve Salon' }));
    const standard = await answerConfirm(user, 'Approve Request 0?', 'Cancel');
    expect(standard).toHaveTextContent('asha@example.com');
    expect(standard).toHaveTextContent('the standard salon fee');
    expect(standard).toHaveTextContent(/link is emailed/);
    expect(approvals).toEqual([]);

    await user.type(screen.getByLabelText(/Custom registration fee/), '1500');
    await user.click(screen.getByRole('button', { name: 'Approve Salon' }));
    const custom = await answerConfirm(user, 'Approve Request 0?', 'Approve salon');
    expect(custom).toHaveTextContent('₹1,500 (custom)');
    await waitFor(() => expect(approvals).toHaveLength(1));
  });

  it('does not promise an email for a business buyer', async () => {
    const user = userEvent.setup();
    requests = [{ ...request(0), request_type: 'regular_buyer' }];
    renderPage(<PendingSalons />, [salonApi]);
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    await user.click(screen.getByRole('button', { name: 'Approve Buyer' }));
    const dialog = await answerConfirm(user, 'Approve Request 0?', 'Cancel');
    expect(dialog).not.toHaveTextContent(/link is emailed/);
    expect(dialog).toHaveTextContent('the standard business buyer fee');
  });

  it('keeps the notes and fee when going to Reject and back', async () => {
    const user = userEvent.setup();
    renderPage(<PendingSalons />, [salonApi]);
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    await user.type(screen.getByLabelText(/Custom registration fee/), '1500');
    await user.type(screen.getByLabelText(/Approval notes/), 'Looks good');
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByLabelText(/Custom registration fee/)).toHaveValue(1500);
    expect(screen.getByLabelText(/Approval notes/)).toHaveValue('Looks good');
  });

  it('lists submitted fields it has no section for, as readable rows', async () => {
    const user = userEvent.setup();
    requests = [
      {
        ...request(0),
        documents: {
          business_hours: { monday: '9 AM - 6 PM', sunday: 'Closed' },
          parking_notes: { level: 'B2', is_free: true },
          current_step: 4,
        },
      },
    ];
    renderPage(<PendingSalons />, [salonApi]);
    await user.click(await screen.findByRole('button', { name: 'Review' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Parking Notes');
    expect(dialog).toHaveTextContent('Level:B2');
    expect(dialog).toHaveTextContent('Is Free:Yes');
    expect(dialog).toHaveTextContent('SundayClosed');
    expect(dialog).not.toHaveTextContent('Current Step');
    expect(dialog).not.toHaveTextContent('{');
  });
});
