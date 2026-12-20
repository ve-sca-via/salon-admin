import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { appointmentApi } from '../services/api/appointmentApi';
import { Appointments } from './Appointments';

const booking = {
  id: 'b1',
  booking_date: '2026-12-20',
  time_slots: ['10:00'],
  status: 'confirmed',
  total_amount: 1500,
  services: [{ service_name: 'Haircut' }],
  profiles: { full_name: 'Asha Rao', email: 'asha@example.com' },
  salons: { business_name: 'Glow', city: 'Delhi' },
};

let requests;
beforeEach(() => {
  requests = [];
  server.use(
    http.get('http://localhost:8000/api/v1/admin/bookings', ({ request }) => {
      requests.push(new URL(request.url).searchParams);
      return HttpResponse.json({ data: [booking] });
    })
  );
});

describe('Appointments', () => {
  it('explains a From date after the To date and asks the server nothing', async () => {
    renderPage(<Appointments />, [appointmentApi]);
    await screen.findByText('Asha Rao');
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(requests).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-20' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('From date is after the To date');
    expect(screen.queryByText('Asha Rao')).toBeNull();
    expect(requests).toHaveLength(2);
  });

  it('sets both dates with Today, and Clear removes every filter', async () => {
    const user = userEvent.setup();
    renderPage(<Appointments />, [appointmentApi]);
    await screen.findByText('Asha Rao');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Today' }));
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    expect(screen.getByLabelText('From')).toHaveValue(today);
    expect(screen.getByLabelText('To')).toHaveValue(today);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByLabelText('From')).toHaveValue('');
    expect(screen.getByLabelText('To')).toHaveValue('');
  });
});
