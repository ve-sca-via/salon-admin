/**
 * Integration tests for the admin Users page: business-buyer labelling and the
 * suspend / reactivate action (PUT /api/v1/admin/users/{id} with is_active).
 * Real userApi slice, backend mocked at the network layer by MSW.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm, confirmDialog, withConfirm } from '../test/confirm';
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
    row({ id: 'u5', full_name: 'Salon Owner', email: 'v@example.com', user_role: 'vendor', salon_id: 's5' }),
  ];
  requestLog = [];
  server.use(
    http.get(USERS, ({ request }) => {
      const isActive = new URL(request.url).searchParams.get('is_active');
      const data = users.filter((u) => isActive === null || String(u.is_active) === isActive);
      return HttpResponse.json({ data, total: data.length });
    }),
    http.put(`${USERS}/:id`, async ({ params, request }) => {
      const body = await request.json();
      requestLog.push({ id: params.id, body });
      const idx = users.findIndex((u) => u.id === params.id);
      users[idx] = { ...users[idx], ...body };
      const hidesSalon = users[idx].user_role === 'vendor' && body.is_active === false;
      return HttpResponse.json({ success: true, data: users[idx], salons_hidden: hidesSalon ? 1 : 0 });
    })
  );
});

function renderPage(route = '/users') {
  const store = configureStore({
    reducer: { [userApi.reducerPath]: userApi.reducer },
    middleware: (gdm) => gdm().concat(userApi.middleware),
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>{withConfirm(<Users />)}</MemoryRouter>
    </Provider>
  );
}

const openMenu = async (user, name) =>
  user.click(within(await rowOf(name)).getByRole('button', { name: `Actions for ${name}` }));
const chooseAction = async (user, name, action) => {
  await openMenu(user, name);
  await user.click(await screen.findByRole('menuitem', { name: action }));
};

const rowOf = async (name) => (await screen.findByText(name)).closest('tr');

describe('Users (admin)', () => {
  it('links an RM to their page and an owner to their salon', async () => {
    renderPage();
    expect(await screen.findByRole('link', { name: 'Ravi RM' })).toHaveAttribute('href', '/rm-management/u2');
    expect(screen.getByRole('link', { name: 'Salon Owner' })).toHaveAttribute('href', '/salons/s5');
    expect(screen.queryByRole('link', { name: 'Old Customer' })).toBeNull();
  });

  it('labels business buyers and offers them in the role filter', async () => {
    renderPage();
    const buyer = await rowOf('Asha Buyer');
    expect(within(buyer).getByText('Business Buyer')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Business Buyer' })).toHaveValue('regular_buyer');
  });

  it('filters by status on the server', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Ravi RM');
    await user.selectOptions(screen.getByLabelText('Status'), 'suspended');
    await waitFor(() => expect(screen.queryByText('Ravi RM')).toBeNull());
    expect(screen.getByText('Old Customer')).toBeInTheDocument();
  });

  it('opens the create form from a link, with a password ready', async () => {
    const user = userEvent.setup();
    renderPage('/users?create=rm');
    const dialog = await screen.findByRole('dialog', { name: 'Create New Relationship Manager' });
    expect(within(dialog).getByLabelText('Password *').value).toHaveLength(12);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows status and suspends an active user after confirming', async () => {
    const user = userEvent.setup();
    renderPage();
    const rm = await rowOf('Ravi RM');
    expect(within(rm).getByText('Active')).toBeInTheDocument();

    await chooseAction(user, 'Ravi RM', 'Suspend');
    await answerConfirm(user, /Suspend Ravi RM/, /suspend/i);

    await waitFor(() => expect(requestLog).toEqual([{ id: 'u2', body: { is_active: false } }]));
    expect(toast.success).toHaveBeenCalledWith('User suspended');
    expect(await within(await rowOf('Ravi RM')).findByText('Suspended')).toBeInTheDocument();
  });

  it('warns that suspending a salon owner hides their salon, and says so after', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseAction(user, 'Salon Owner', 'Suspend');
    const dialog = await answerConfirm(user, /Suspend Salon Owner/, /suspend/i);

    expect(dialog).toHaveTextContent(/salon will also be taken off/);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('User suspended and their salon hidden'));
  });

  it('reactivates a suspended user', async () => {
    const user = userEvent.setup();
    renderPage();
    const customer = await rowOf('Old Customer');
    expect(within(customer).getByText('Suspended')).toBeInTheDocument();

    await chooseAction(user, 'Old Customer', 'Reactivate');
    await answerConfirm(user, /Reactivate Old Customer/, /reactivate/i);

    await waitFor(() => expect(requestLog).toEqual([{ id: 'u3', body: { is_active: true } }]));
    expect(toast.success).toHaveBeenCalledWith('User reactivated');
  });

  it('does nothing when the admin cancels the confirm', async () => {
    const user = userEvent.setup();
    renderPage();
    await chooseAction(user, 'Ravi RM', 'Suspend');
    await answerConfirm(user, /Suspend Ravi RM/, 'Cancel');
    expect(requestLog).toEqual([]);
  });

  it('deletes only after DELETE is typed, and shows a refusal from the server as it is', async () => {
    const deleted = [];
    server.use(
      http.delete(`${USERS}/:id`, ({ params }) => {
        deleted.push(params.id);
        return HttpResponse.json({ detail: 'User has 3 bookings' }, { status: 400 });
      })
    );
    const user = userEvent.setup();
    renderPage();
    await chooseAction(user, 'Old Customer', 'Delete');
    const { getByRole, getByLabelText } = await confirmDialog(/Delete Old Customer/);
    expect(getByRole('button', { name: /^delete/i })).toBeDisabled();

    await user.type(getByLabelText(/DELETE/), 'DELETE');
    await user.click(getByRole('button', { name: /^delete/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('User has 3 bookings'));
    expect(deleted).toEqual(['u3']);
    expect(await rowOf('Old Customer')).toBeInTheDocument();
  });

  it('shows an error with a retry, not an empty list, when loading fails', async () => {
    server.use(http.get(USERS, () => HttpResponse.json({ detail: 'boom' }, { status: 500 })));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/no users/i)).toBeNull();
  });

  it('offers only Edit on admin accounts', async () => {
    const user = userEvent.setup();
    renderPage();
    const admin = await rowOf('Main Admin');
    await user.click(within(admin).getByRole('button', { name: /actions for/i }));
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Edit']);
  });
});
