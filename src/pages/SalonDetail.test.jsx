import { describe, it, expect, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { salonApi } from '../services/api/salonApi';
import SalonDetail from './SalonDetail';

const SALON = 'http://localhost:8000/api/v1/admin/salons/s1';
const rm = (id, name) => ({ id, employee_id: `RM-${id}`, profiles: { full_name: name } });

const overview = (over = {}) => ({
  salon: {
    id: 's1',
    business_name: 'Glow Studio',
    city: 'Pune',
    state: 'Maharashtra',
    salon_type: 'salon',
    vendor_id: 'v1',
    is_active: true,
    is_verified: true,
    registration_fee_paid: true,
    average_rating: 4.5,
    total_reviews: 2,
    created_at: '2026-12-01T10:00:00Z',
    rm_profiles: rm('rm2', 'Ravi Kumar'),
  },
  onboarding: { id: 'req1', submitted_at: '2026-11-20T10:00:00Z', reviewed_at: '2026-11-25T10:00:00Z', rm: rm('rm1', 'Asha Rao') },
  stats: { total_bookings: 3, completed_bookings: 1, cancelled_bookings: 1, booking_value: 800, product_orders: 1, product_spend: 1200 },
  bookings: [{ id: 'b1', booking_number: 'BK-1', booking_date: '2026-12-10', customer_name: 'Neha', status: 'completed', total_amount: 500 }],
  product_orders: [{ id: 'o1', order_number: 'ORD-1', status: 'delivered', total_amount: 1200, created_at: '2026-12-02T00:00:00Z',
    product_order_items: [{ product_name: 'Shampoo', quantity: 2 }] }],
  activity: [],
  ...over,
});

const show = (body) => {
  server.use(http.get(SALON, () => HttpResponse.json({ success: true, data: body })));
  renderPage(
    <Routes><Route path="/salons/:salonId" element={<SalonDetail />} /></Routes>,
    [salonApi],
    { route: '/salons/s1' }
  );
};

beforeEach(() => server.resetHandlers());

describe('SalonDetail', () => {
  it('links the RM who onboarded the salon and the one who has it now', async () => {
    show(overview());
    expect(await screen.findByRole('link', { name: /Asha Rao/ })).toHaveAttribute('href', '/rm-management/rm1');
    expect(screen.getByRole('link', { name: /Ravi Kumar/ })).toHaveAttribute('href', '/rm-management/rm2');
    expect(screen.getByText('Now looked after by')).toBeInTheDocument();
  });

  it('shows bookings, product orders and their totals', async () => {
    show(overview());
    expect(await screen.findByText('BK-1')).toBeInTheDocument();
    expect(screen.getAllByText('2 × Shampoo').length).toBeGreaterThan(0);
    expect(screen.getByText('Products bought').parentElement).toHaveTextContent('₹1,200');
    expect(screen.getByText('Booking value').parentElement).toHaveTextContent('₹800');
  });

  it('leaves bookings out for a business buyer', async () => {
    const data = overview({ onboarding: null });
    data.salon = { ...data.salon, salon_type: 'regular_buyer', rm_profiles: undefined };
    show(data);
    expect(await screen.findByText('Business buyer')).toBeInTheDocument();
    expect(screen.queryByText('Recent bookings')).toBeNull();
    expect(screen.getByText('Self-registered, no RM.')).toBeInTheDocument();
  });

  it('says so when the salon does not exist', async () => {
    server.use(http.get(SALON, () => HttpResponse.json({ detail: 'Salon s1 not found' }, { status: 404 })));
    renderPage(
      <Routes><Route path="/salons/:salonId" element={<SalonDetail />} /></Routes>,
      [salonApi],
      { route: '/salons/s1' }
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Salon s1 not found');
  });
});
