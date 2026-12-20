import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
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
});
