import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { answerConfirm } from '../test/confirm';
import { renderPage } from '../test/renderPage';
import { featureApi } from '../services/api/featureApi';
import FeatureFlags from './FeatureFlags';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), warn: vi.fn() },
}));

const FEATURES = 'http://localhost:8000/api/v1/features/admin';

let updates;
beforeEach(() => {
  updates = [];
  server.use(
    http.get(`${FEATURES}/all`, () =>
      HttpResponse.json({ features: [{ key: 'blog', name: 'Blog', status: 'internal', description: 'Posts' }] })
    ),
    http.all(`${FEATURES}/:key`, async ({ request }) => {
      updates.push(await request.json());
      return HttpResponse.json({ success: true });
    })
  );
});

describe('FeatureFlags', () => {
  it('sends nothing when enabling is cancelled, and one request when confirmed', async () => {
    const user = userEvent.setup();
    renderPage(<FeatureFlags />, [featureApi]);
    const heading = await screen.findByRole('heading', { name: 'Blog' });
    expect(heading).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /enable/i }));
    const dialog = await answerConfirm(user, 'Enable Blog?', 'Cancel');
    expect(dialog).toHaveTextContent(/visible to the client straight away/);
    expect(updates).toEqual([]);

    await user.click(screen.getByRole('button', { name: /enable/i }));
    await answerConfirm(user, 'Enable Blog?', 'Enable feature');
    await waitFor(() => expect(updates).toHaveLength(1));
  });
});
