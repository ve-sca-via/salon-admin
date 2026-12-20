import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm } from '../test/confirm';
import { renderPage } from '../test/renderPage';
import { salonApi } from '../services/api/salonApi';
import Salons from './Salons';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), warn: vi.fn() },
}));

import { toast } from 'react-toastify';

const SALONS = 'http://localhost:8000/api/v1/admin/salons';
const salon = (i) => ({
  id: `s${i}`,
  business_name: `Studio ${String(i).padStart(3, '0')}`,
  city: 'Delhi',
  state: 'Delhi',
  email: `s${i}@example.com`,
  phone: '+919876543210',
  is_active: true,
  is_verified: true,
  registration_fee_paid: true,
  created_at: '2026-01-01T00:00:00Z',
});

let salons;
let pages;
let changes;

beforeEach(() => {
  vi.clearAllMocks();
  salons = Array.from({ length: 250 }, (_, i) => salon(i));
  pages = [];
  changes = [];
  server.use(
    http.get(SALONS, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const offset = Number(params.get('offset') || 0);
      const limit = Number(params.get('limit') || 50);
      pages.push({ offset, limit });
      const data = salons.slice(offset, offset + limit);
      return HttpResponse.json({ success: true, data, count: data.length });
    }),
    http.put(`${SALONS}/:id/status`, async ({ params, request }) => {
      const body = await request.json();
      changes.push({ id: params.id, body });
      salons = salons.map((s) => (s.id === params.id ? { ...s, ...body } : s));
      return HttpResponse.json({ success: true });
    })
  );
});

const choose = async (user, name, action) => {
  await user.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
  await user.click(await screen.findByRole('menuitem', { name: action }));
};

describe('Salons (admin)', () => {
  it('loads every salon, and search and counts cover all of them', async () => {
    const user = userEvent.setup();
    renderPage(<Salons />, [salonApi]);
    await screen.findByText('Studio 000');
    expect(pages).toEqual([{ offset: 0, limit: 200 }, { offset: 200, limit: 200 }]);
    expect(screen.getAllByText(/250/).length).toBeGreaterThan(0);

    await user.type(screen.getByLabelText('Search salons'), 'Studio 249');
    expect(await screen.findByText('Studio 249')).toBeInTheDocument();
  });

  it('shows an error when one page fails, instead of part of the list', async () => {
    server.use(
      http.get(SALONS, ({ request }) =>
        new URL(request.url).searchParams.get('offset') === '200'
          ? HttpResponse.json({ detail: 'boom' }, { status: 500 })
          : HttpResponse.json({ data: salons.slice(0, 200) })
      )
    );
    renderPage(<Salons />, [salonApi]);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('Studio 000')).toBeNull();
    // Exact name: no "0" that would read as "no salons".
    expect(screen.getByRole('button', { name: 'All Salons' })).toBeInTheDocument();
  });

  it('deactivates only after confirming, with one request', async () => {
    const user = userEvent.setup();
    renderPage(<Salons />, [salonApi]);

    await choose(user, 'Studio 000', /deactivate/i);
    const dialog = await answerConfirm(user, 'Deactivate Studio 000?', 'Cancel');
    expect(dialog).toHaveTextContent(/hidden from the public site/);
    expect(changes).toEqual([]);

    await choose(user, 'Studio 000', /deactivate/i);
    await answerConfirm(user, 'Deactivate Studio 000?', 'Deactivate salon');
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(changes).toEqual([{ id: 's0', body: { is_active: false } }]);
  });
});
