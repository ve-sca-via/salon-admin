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
  it("links a buyer who has a salon to the salon's page", async () => {
    orders = [order({ salon_id: 's9' }), order({ id: 'o2', order_number: 'ORD-2', profiles: { full_name: 'Walk In' } })];
    renderPage(<ProductOrders />, [productOrderApi]);
    expect(await screen.findByRole('link', { name: 'Asha Rao' })).toHaveAttribute('href', '/salons/s9');
    expect(screen.queryByRole('link', { name: 'Walk In' })).toBeNull();
  });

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

  it('marks delivered only after confirming', async () => {
    const user = userEvent.setup();
    renderPage(<ProductOrders />, [productOrderApi]);
    await user.click(await screen.findByRole('button', { name: 'View & Update' }));
    await user.selectOptions(screen.getByLabelText('Update Order Status'), 'delivered');
    await user.click(screen.getByRole('button', { name: 'Update Status' }));
    const dialog = await answerConfirm(user, 'Mark order ORD-1 as delivered?', 'Cancel');
    expect(dialog).toHaveTextContent('This is final and the customer may be notified.');
    expect(updates).toEqual([]);
  });

  it('filters the orders that need a refund and counts them', async () => {
    const user = userEvent.setup();
    orders = [
      order(),
      order({ id: 'o2', order_number: 'ORD-2', status: 'cancelled' }),
      order({ id: 'o3', order_number: 'ORD-3', status: 'cancelled', payment_status: 'refunded' }),
      order({ id: 'o4', order_number: 'ORD-4', status: 'cancelled', payment_status: 'pending' }),
    ];
    renderPage(<ProductOrders />, [productOrderApi]);
    await screen.findByText('ORD-1');
    await user.selectOptions(screen.getByLabelText('Status'), 'Refund needed (1)');
    expect(screen.getByText('ORD-2')).toBeInTheDocument();
    for (const other of ['ORD-1', 'ORD-3', 'ORD-4']) expect(screen.queryByText(other)).toBeNull();
  });

  it('searches by order number, customer name and phone', async () => {
    const user = userEvent.setup();
    orders = [
      order(),
      order({ id: 'o2', order_number: 'ORD-2', profiles: { full_name: 'Binu Das', phone: '+919000011111' } }),
    ];
    renderPage(<ProductOrders />, [productOrderApi]);
    const search = await screen.findByLabelText('Search orders');
    await screen.findByText('ORD-1');
    for (const text of ['ord-2', 'binu', '90000 11111']) {
      await user.clear(search);
      await user.type(search, text);
      await waitFor(() => expect(screen.queryByText('ORD-1')).toBeNull());
      expect(screen.getByText('ORD-2')).toBeInTheDocument();
    }
  });

  it('opens filtered from a link, and ignores an unknown status', async () => {
    orders = [order(), order({ id: 'o2', order_number: 'ORD-2', status: 'cancelled' })];
    const { unmount } = renderPage(<ProductOrders />, [productOrderApi], { route: '/product-orders?status=refund_needed' });
    expect(await screen.findByText('ORD-2')).toBeInTheDocument();
    expect(screen.queryByText('ORD-1')).toBeNull();
    unmount();

    renderPage(<ProductOrders />, [productOrderApi], { route: '/product-orders?status=nonsense' });
    expect(await screen.findByText('ORD-1')).toBeInTheDocument();
    expect(screen.getByLabelText('Status')).toHaveValue('');
  });
});
