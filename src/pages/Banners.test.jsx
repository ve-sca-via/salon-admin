/**
 * Integration tests for the admin Banners page: placement filter, and the
 * placement and audience a banner is saved with. Backend mocked by MSW.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { bannerApi } from '../services/api/bannerApi';
import Banners from './Banners';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const BANNERS = 'http://localhost:8000/api/v1/banners';
const banner = (id, title, placement, audience = 'all') => ({
  id, title, image_url: `https://img.example/${id}.png`, link_url: null, placement, audience, sort_order: 0, is_active: true,
});

let placements;
let saved;

beforeEach(() => {
  placements = [];
  saved = null;
  const all = [banner('b1', 'Diwali offers', 'home'), banner('b2', 'Salon-grade hair care', 'shop', 'b2b')];
  server.use(
    http.get(`${BANNERS}/admin/all`, ({ request }) => {
      const placement = new URL(request.url).searchParams.get('placement');
      placements.push(placement);
      return HttpResponse.json({ success: true, banners: all.filter((b) => !placement || b.placement === placement) });
    }),
    http.put(`${BANNERS}/:id`, async ({ request }) => {
      saved = await request.json();
      return HttpResponse.json({ success: true, banner: all[1] });
    })
  );
});

describe('Banners (admin)', () => {
  it('shows each banner with its placement and audience, and filters by placement on the server', async () => {
    const user = userEvent.setup();
    renderPage(<Banners />, [bannerApi]);
    expect(await screen.findByText('Diwali offers')).toBeInTheDocument();
    const shopRow = screen.getByText('Salon-grade hair care').closest('li');
    expect(within(shopRow).getByText('Shop')).toBeInTheDocument();
    expect(within(shopRow).getByText('B2B buyers')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Shop page' }));
    await waitFor(() => expect(screen.queryByText('Diwali offers')).not.toBeInTheDocument());
    expect(placements).toContain('shop');
  });

  it('starts a new banner in the shop when the list shows the shop, and closes untouched without asking', async () => {
    const user = userEvent.setup();
    renderPage(<Banners />, [bannerApi]);
    await screen.findByText('Diwali offers');
    await user.click(screen.getByRole('button', { name: 'Shop page' }));
    await user.click(screen.getByRole('button', { name: '+ Add Banner' }));

    expect(screen.getByRole('combobox', { name: 'Placement' })).toHaveValue('shop');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Add New Banner')).not.toBeInTheDocument());
    expect(screen.queryByText('Discard your changes?')).not.toBeInTheDocument();
  });

  it('previews a shop banner on a phone and on desktop, and saves its placement and audience', async () => {
    const user = userEvent.setup();
    renderPage(<Banners />, [bannerApi]);
    await screen.findByText('Salon-grade hair care');
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[1]);

    expect(screen.getByAltText('Banner on a phone')).toBeInTheDocument();
    expect(screen.getByAltText('Banner on desktop')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Shown to'), 'retail');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(saved).toMatchObject({ placement: 'shop', audience: 'retail' }));
  });
});
