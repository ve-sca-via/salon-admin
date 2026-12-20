import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm, confirmDialog } from '../test/confirm';
import { renderPage } from '../test/renderPage';
import { configApi } from '../services/api/configApi';
import { SystemConfig } from './SystemConfig';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), warn: vi.fn() },
}));

const CONFIG = 'http://localhost:8000/api/v1/admin/config';
const setting = (over) => ({ config_type: 'string', description: 'About it', is_active: true, updated_at: '2026-12-01T00:00:00Z', ...over });

let saved;
beforeEach(() => {
  vi.clearAllMocks();
  saved = [];
  const list = [
    setting({ id: 1, config_key: 'convenience_fee_percentage', config_value: '10', config_type: 'number' }),
    setting({ id: 2, config_key: 'delivery_webhook_secret', config_value: 'old-hidden-value' }),
  ];
  server.use(
    http.get(`${CONFIG}/available-keys`, () =>
      HttpResponse.json([
        { config_key: 'convenience_fee_percentage', label: 'Convenience fee (%)', config_type: 'number' },
        { config_key: 'delivery_webhook_secret', label: 'Delivery secret', config_type: 'string' },
      ])
    ),
    http.get(CONFIG, () => HttpResponse.json(list)),
    http.get(`${CONFIG}/`, () => HttpResponse.json(list)),
    http.put(`${CONFIG}/:key`, async ({ params, request }) => {
      saved.push({ key: params.key, ...(await request.json()) });
      return HttpResponse.json({ success: true });
    }),
    http.delete(`${CONFIG}/:key`, ({ params }) => {
      saved.push({ deleted: params.key });
      return HttpResponse.json({ success: true });
    })
  );
});

const edit = async (user, index) => {
  await screen.findByRole('heading', { name: /Convenience fee/ });
  await user.click(screen.getAllByRole('button', { name: 'Edit' })[index]);
};

describe('SystemConfig', () => {
  it('shows old → new and saves only after confirming', async () => {
    const user = userEvent.setup();
    renderPage(<SystemConfig />, [configApi]);
    await edit(user, 0);
    await user.clear(screen.getByLabelText('Value *'));
    await user.type(screen.getByLabelText('Value *'), '12');

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    const dialog = await answerConfirm(user, 'Change Convenience fee (%)?', 'Cancel');
    expect(dialog).toHaveTextContent('10 → 12');
    expect(dialog).toHaveTextContent('This takes effect immediately.');
    expect(saved).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await answerConfirm(user, 'Change Convenience fee (%)?', 'Save change');
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({ key: 'convenience_fee_percentage', config_value: '12' });
  });

  it('saves a new description without asking', async () => {
    const user = userEvent.setup();
    renderPage(<SystemConfig />, [configApi]);
    await edit(user, 0);
    await user.type(screen.getByLabelText('Description'), ' more');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(saved).toHaveLength(1));
  });

  it('never shows a secret, old or new', async () => {
    const user = userEvent.setup();
    renderPage(<SystemConfig />, [configApi]);
    await edit(user, 1);
    expect(screen.getByLabelText('Value *')).toHaveAttribute('type', 'password');
    await user.clear(screen.getByLabelText('Value *'));
    await user.type(screen.getByLabelText('Value *'), 'brand-new-value');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    const { dialog } = await confirmDialog('Change Delivery secret?');
    expect(dialog).toHaveTextContent('a new value');
    expect(document.body).not.toHaveTextContent('old-hidden-value');
    expect(document.body).not.toHaveTextContent('brand-new-value');
  });

  it('asks before deleting, with the secret masked', async () => {
    const user = userEvent.setup();
    renderPage(<SystemConfig />, [configApi]);
    await user.click(await screen.findByRole('button', { name: 'Actions for Delivery secret' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await answerConfirm(user, 'Delete Delivery secret?', 'Cancel');
    expect(dialog).toHaveTextContent('delivery_webhook_secret');
    expect(dialog).not.toHaveTextContent('old-hidden-value');
    expect(saved).toEqual([]);
  });
});
