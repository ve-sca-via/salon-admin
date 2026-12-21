import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { adminApi } from '../services/api/adminApi';
import { partnerApi } from '../services/api/partnerApi';
import { productOrderApi } from '../services/api/productOrderApi';
import { Dashboard } from './Dashboard';

const API = 'http://localhost:8000/api/v1';
const fail = () => HttpResponse.json({ detail: 'boom' }, { status: 500 });

let stats;
let orders;
let newPartners;
let activity;
beforeEach(() => {
  stats = {
    pending_requests: 3, pending_payment_salons: 0, total_salons: 1284, active_salons: 1103, total_rms: 24,
    total_bookings: 45210, today_bookings: 87, total_revenue: 12345678, this_month_revenue: 124999,
  };
  orders = [
    { id: 1, status: 'paid', payment_status: 'completed' },
    { id: 2, status: 'paid', payment_status: 'completed' },
    { id: 3, status: 'cancelled', payment_status: 'completed' },
    { id: 4, status: 'cancelled', payment_status: 'refunded' },
  ];
  newPartners = 0;
  activity = Array.from({ length: 8 }, (_, i) => ({
    id: i, action: i === 0 ? 'email_login' : 'salon_approved', details: { salon_name: `Studio ${i}` }, created_at: '2026-12-01T00:00:00Z',
  }));
  server.use(
    http.get(`${API}/admin/stats`, () => HttpResponse.json(stats)),
    http.get(`${API}/admin/recent-activity`, () => HttpResponse.json({ data: activity })),
    http.get(`${API}/admin/trends`, () =>
      HttpResponse.json({
        data: Array.from({ length: 30 }, (_, i) => ({
          date: `2026-11-${String(i + 1).padStart(2, '0')}`, bookings: 2, new_salons: i < 4 ? 1 : 0, product_orders: 1, revenue: 1000,
        })),
      })
    ),
    http.get(`${API}/admin/product-orders/`, () => HttpResponse.json(orders)),
    http.get(`${API}/partners/requests`, () => HttpResponse.json({ requests: [], total: newPartners }))
  );
});

const show = () => renderPage(<Dashboard />, [adminApi, partnerApi, productOrderApi]);
const attention = (name) => screen.findByRole('link', { name });

describe('Dashboard', () => {
  it('lists what needs attention, with counts first, each linking to its list', async () => {
    show();
    expect(await attention('Salon requests to review 3')).toHaveAttribute('href', '/pending-salons');
    expect(await attention('Orders to ship 2')).toHaveAttribute('href', '/product-orders?status=paid');
    expect(await attention('Refunds owed 1')).toHaveAttribute('href', '/product-orders?status=refund_needed');
    expect(await attention('Registration payments pending 0')).toHaveAttribute('href', '/salons?tab=needs_payment');
    expect(await attention('New partner requests 0')).toHaveAttribute('href', '/partner-requests?status=new');

    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('link').map((link) => link.textContent);
    expect(rows.map((text) => Number(text.match(/\d+$/)[0]) > 0)).toEqual([true, true, true, false, false]);
  });

  it('shows the key numbers', async () => {
    show();
    expect(await screen.findByText('1,103 of 1,284')).toBeInTheDocument();
    expect(screen.getByText('₹1,24,999')).toBeInTheDocument();
    expect(screen.getByText('All time ₹1,23,45,678')).toBeInTheDocument();
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    expect(screen.getByRole('link', { name: /Today's bookings/ })).toHaveAttribute(
      'href',
      `/appointments?date_from=${today}&date_to=${today}`
    );
  });

  it('totals the last 30 days', async () => {
    show();
    expect(await screen.findByText('60 total')).toBeInTheDocument();
    expect(screen.getByText('₹30,000')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /New salons/ })).toHaveTextContent('4');
    expect(screen.getByRole('link', { name: /Product orders/ })).toHaveTextContent('30');
  });

  it('shows no zeros when the numbers fail to load, and retries', async () => {
    const user = userEvent.setup();
    server.use(http.get(`${API}/admin/stats`, fail));
    orders = [];
    show();
    const retry = await screen.findByRole('button', { name: 'Try again: Salon requests to review' });
    expect(await attention('Salon requests to review —')).toBeInTheDocument();
    expect(await attention('Registration payments pending —')).toBeInTheDocument();
    expect(screen.queryByText('Nothing needs your attention.')).toBeNull();
    expect(screen.queryByText("Today's bookings")).toBeNull();
    expect(screen.queryByText(/₹0/)).toBeNull();
    // The other sources still show.
    expect(await attention('Orders to ship 0')).toBeInTheDocument();

    server.use(http.get(`${API}/admin/stats`, () => HttpResponse.json(stats)));
    await user.click(retry);
    expect(await attention('Salon requests to review 3')).toBeInTheDocument();
  });

  it('says when nothing needs attention', async () => {
    stats.pending_requests = 0;
    orders = [];
    show();
    expect(await screen.findByText('Nothing needs your attention.')).toBeInTheDocument();
  });

  it('shows five events without sign-ins, or an error', async () => {
    const { unmount } = show();
    await waitFor(() => expect(screen.getAllByText(/Approved salon/)).toHaveLength(5));
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/activity');
    unmount();

    server.use(http.get(`${API}/admin/recent-activity`, fail));
    show();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText('No activity yet')).toBeNull();
  });
});
