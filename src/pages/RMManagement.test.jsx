import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { userApi } from '../services/api/userApi';
import { RMManagement } from './RMManagement';

const rm = (i, over) => ({
  id: `rm${i}`,
  employee_id: `RM-00${i}`,
  performance_score: 10 * i,
  profiles: { full_name: `Manager ${i}`, email: `rm${i}@example.com`, phone: `+91900000000${i}`, is_active: true, ...over },
});

beforeEach(() => {
  server.use(
    http.get('http://localhost:8000/api/v1/admin/rms', () =>
      HttpResponse.json([rm(1, { full_name: 'Asha Rao' }), rm(2), rm(3)])
    )
  );
});

describe('RMManagement', () => {
  it('searches by name, employee ID and phone, while the totals stay for everyone', async () => {
    const user = userEvent.setup();
    renderPage(<RMManagement />, [userApi]);
    await screen.findByText('Manager 2');
    const search = screen.getByLabelText('Search relationship managers');
    for (const text of ['asha', 'rm-001', '90000 00001']) {
      await user.clear(search);
      await user.type(search, text);
      await waitFor(() => expect(screen.queryByText('Manager 2')).toBeNull());
      expect(screen.getByText('Asha Rao')).toBeInTheDocument();
    }
    expect(screen.getByText('Total RMs').parentElement).toHaveTextContent('3');
  });

  it('shows contact links and labels every field of the edit form', async () => {
    const user = userEvent.setup();
    renderPage(<RMManagement />, [userApi]);
    const row = (await screen.findByText('Asha Rao')).closest('tr');
    await user.click(within(row).getByRole('button', { name: 'View' }));
    expect(screen.getByRole('link', { name: 'rm1@example.com' })).toHaveAttribute('href', 'mailto:rm1@example.com');
    await user.click(screen.getAllByRole('button', { name: 'Close' }).at(-1));

    await user.click(within(row).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Full Name *')).toHaveValue('Asha Rao');
    expect(screen.getByLabelText('Manager Notes')).toBeInTheDocument();
  });
});
