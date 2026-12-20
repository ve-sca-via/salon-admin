import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm } from '../test/confirm';
import { renderPage } from '../test/renderPage';
import { productOrderApi } from '../services/api/productOrderApi';
import { ProductOrders } from './ProductOrders';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), warn: vi.fn() },
}));

const ORDERS = 'http://localhost:8000/api/v1/admin/product-orders';
const order = (over) => ({
  id: 'o1',
  order_number: 'ORD-1',
  status: 'paid',
  payment_status: 'completed',
  total_amount: 124999,
  created_at: '2026-12-01T00:00:00Z',
  profiles: { full_name: 'Asha Rao', phone: '+919876543210' },
  shipping_address: {},
  items: [],
  ...over,
});

let orders;
let updates;
beforeEach(() => {
  vi.clearAllMocks();
  orders = [order()];
  updates = [];
  server.use(
    http.get(`${ORDERS}/`, () => HttpResponse.json(orders)),
    http.get(`${ORDERS}/:id/events`, () => HttpResponse.json({ events: [] })),
    http.all(`${ORDERS}/:id/status`, async ({ request }) => {
      updates.push(await request.json());
      return HttpResponse.json({ success: true, refund_required: true });
    })
  );
});

describe('ProductOrders', () => {
  it('cancels a paid order only after a warning that it does not refund', async () => {
    const user = userEvent.setup();
    renderPage(<ProductOrders />, [productOrderApi]);
    await user.click(await screen.findByRole('button', { name: 'View & Update' }));
    await user.selectOptions(screen.getByLabelText('Update Order Status'), 'cancelled');

    await user.click(screen.getByRole('button', { name: 'Update Status' }));
    const dialog = await answerConfirm(user, 'Cancel order ORD-1?', 'Keep order');
    expect(dialog).toHaveTextContent('₹1,24,999');
    expect(dialog).toHaveTextContent(/cannot be undone/);
    expect(dialog).toHaveTextContent(/go back into stock/);
    expect(dialog).toHaveTextContent(/does not refund the customer/);
    expect(updates).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Update Status' }));
    await answerConfirm(user, 'Cancel order ORD-1?', 'Cancel order');
    await waitFor(() => expect(updates).toEqual([{ status: 'cancelled', restock: true }]));
  });
});
