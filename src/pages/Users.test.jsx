/**
 * Integration tests for the admin Users page: business-buyer labelling and the
 * suspend / reactivate action (PUT /api/v1/admin/users/{id} with is_active).
 * Real userApi slice, backend mocked at the network layer by MSW.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { userApi } from '../services/api/userApi';
import { Users } from './Users';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
import { toast } from 'react-toastify';

const USERS = 'http://localhost:8000/api/v1/admin/users';

const row = (over) => ({
  phone: null,
  created_at: '2026-12-01T00:00:00Z',
  is_active: true,
  ...over,
});

let users;
let requestLog;

beforeEach(() => {
  vi.clearAllMocks();
  users = [
    row({ id: 'u1', full_name: 'Asha Buyer', email: 'buyer@example.com', user_role: 'regular_buyer' }),
    row({ id: 'u2', full_name: 'Ravi RM', email: 'rm@example.com', user_role: 'relationship_manager' }),
    row({ id: 'u3', full_name: 'Old Customer', email: 'c@example.com', user_role: 'customer', is_active: false }),
    row({ id: 'u4', full_name: 'Main Admin', email: 'admin@example.com', user_role: 'admin' }),
    row({ id: 'u5', full_name: 'Salon Owner', email: 'v@example.com', user_role: 'vendor' }),
  ];
  requestLog = [];
  server.use(
    http.get(USERS, () => HttpResponse.json({ data: users, total: users.length })),
    http.put(`${USERS}/:id`, async ({ params, request }) => {
      const body = await request.json();
      requestLog.push({ id: params.id, body });
      const idx = users.findIndex((u) => u.id === params.id);
      users[idx] = { ...users[idx], ...body };
      const hidesSalon = users[idx].user_role === 'vendor' && body.is_active === false;
      return HttpResponse.json({ success: true, data: users[idx], salons_hidden: hidesSalon ? 1 : 0 });
    })
  );
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

function renderPage() {
  const store = configureStore({
    reducer: { [userApi.reducerPath]: userApi.reducer },
    middleware: (gdm) => gdm().concat(userApi.middleware),
  });
  return render(
    <Provider store={store}>
      <Users />
    </Provider>
  );
}

const rowOf = async (name) => (await screen.findByText(name)).closest('tr');

describe('Users (admin)', () => {
  it('labels business buyers and offers them in the role filter', async () => {
    renderPage();
    const buyer = await rowOf('Asha Buyer');
    expect(within(buyer).getByText('Business Buyer')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Business Buyer' })).toHaveValue('regular_buyer');
  });

  it('shows status and suspends an active user after confirming', async () => {
    const user = userEvent.setup();
    renderPage();
    const rm = await rowOf('Ravi RM');
    expect(within(rm).getByText('Active')).toBeInTheDocument();

    await user.click(within(rm).getByRole('button', { name: 'Suspend' }));

    await waitFor(() => expect(requestLog).toEqual([{ id: 'u2', body: { is_active: false } }]));
    expect(toast.success).toHaveBeenCalledWith('User suspended');
    expect(await within(await rowOf('Ravi RM')).findByText('Suspended')).toBeInTheDocument();
  });

  it('warns that suspending a salon owner hides their salon, and says so after', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(await rowOf('Salon Owner')).getByRole('button', { name: 'Suspend' }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/salon will also be taken off/));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('User suspended and their salon hidden'));
  });

  it('reactivates a suspended user', async () => {
    const user = userEvent.setup();
    renderPage();
    const customer = await rowOf('Old Customer');
    expect(within(customer).getByText('Suspended')).toBeInTheDocument();

    await user.click(within(customer).getByRole('button', { name: 'Reactivate' }));

    await waitFor(() => expect(requestLog).toEqual([{ id: 'u3', body: { is_active: true } }]));
    expect(toast.success).toHaveBeenCalledWith('User reactivated');
  });

  it('does nothing when the admin cancels the confirm', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    renderPage();
    await user.click(within(await rowOf('Ravi RM')).getByRole('button', { name: 'Suspend' }));
    expect(requestLog).toEqual([]);
  });

  it('offers no suspend button on admin accounts', async () => {
    renderPage();
    const admin = await rowOf('Main Admin');
    expect(within(admin).queryByRole('button', { name: /suspend|reactivate/i })).toBeNull();
  });
});
