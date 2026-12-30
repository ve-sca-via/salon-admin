/**
 * Integration tests for the admin Shop page (categories and collections tabs),
 * with the real productApi slice and the backend mocked by MSW.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { answerConfirm } from '../test/confirm';
import { productApi } from '../services/api/productApi';
import Shop from './Shop';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));
import { toast } from 'react-toastify';

const SHOP = 'http://localhost:8000/api/v1/shop/admin';
const PRODUCTS = 'http://localhost:8000/api/v1/products';
const HOUR = 3600 * 1000;
const iso = (offset) => new Date(Date.now() + offset).toISOString();

const category = (id, name, sort_order, product_count) => ({
  id, name, slug: name.toLowerCase().replace(/ /g, '-'), image_url: null, sort_order, is_active: true, product_count,
});

const collection = (overrides) => ({
  id: 'col', title: 'Row', subtitle: null, slug: 'row', kind: 'row', image_url: null, audience: 'all',
  sort_order: 0, is_active: true, starts_at: null, ends_at: null, discount_percent: null,
  items: [{ product_id: 'p1', sort_order: 0, name: 'Hair Serum', image_url: null, is_active: true, stock_quantity: 4 }],
  ...overrides,
});

let categories;
let collections;
let requests;

beforeEach(() => {
  requests = [];
  categories = [category('c1', 'Hair Care', 0, 3), category('c2', 'Makeup', 1, 0)];
  collections = [
    collection({ id: 'live', title: 'Weekend flash deal', kind: 'flash_deal', ends_at: iso(5 * HOUR), discount_percent: 20, sort_order: 0 }),
    collection({ id: 'soon', title: 'Summer skin', starts_at: iso(48 * HOUR), sort_order: 1 }),
    collection({ id: 'over', title: 'Diwali picks', ends_at: iso(-HOUR), sort_order: 2 }),
    collection({ id: 'off', title: 'Bulk-buy', audience: 'b2b', is_active: false, items: [], sort_order: 3 }),
  ];
  const log = async (method, url, request) => {
    const body = request.method === 'DELETE' ? null : await request.json();
    requests.push({ method, url: new URL(url).pathname.replace('/api/v1/', ''), body });
    return body;
  };
  server.use(
    http.get(`${SHOP}/categories`, () => HttpResponse.json({ success: true, categories })),
    http.put(`${SHOP}/categories/reorder`, async ({ request }) => {
      await log('PUT', request.url, request);
      return HttpResponse.json({ success: true, categories });
    }),
    http.put(`${SHOP}/categories/:id`, async ({ request, params }) => {
      const body = await log('PUT', request.url, request);
      const i = categories.findIndex((c) => c.id === params.id);
      categories[i] = { ...categories[i], ...body };
      return HttpResponse.json({ success: true, category: categories[i] });
    }),
    http.delete(`${SHOP}/categories/:id`, async ({ request }) => {
      await log('DELETE', request.url, request);
      return HttpResponse.json({ success: true, message: 'Category deleted' });
    }),
    http.get(`${SHOP}/collections`, () => HttpResponse.json({ success: true, collections })),
    http.post(`${SHOP}/collections`, async ({ request }) => {
      const body = await log('POST', request.url, request);
      const created = collection({ ...body, id: 'new', items: [] });
      collections.push(created);
      return HttpResponse.json({ success: true, collection: created });
    }),
    http.put(`${SHOP}/collections/:id/items`, async ({ request }) => {
      await log('PUT', request.url, request);
      return HttpResponse.json({ success: true, collection: collections.at(-1) });
    }),
    http.put(`${SHOP}/collections/:id`, async ({ request, params }) => {
      const body = await log('PUT', request.url, request);
      const i = collections.findIndex((c) => c.id === params.id);
      collections[i] = { ...collections[i], ...body };
      return HttpResponse.json({ success: true, collection: collections[i] });
    }),
    http.get(`${PRODUCTS}/admin/all`, ({ request }) => {
      const search = new URL(request.url).searchParams.get('search') || '';
      const all = [
        { id: 'p1', name: 'Hair Serum', image_urls: [], is_active: true, stock_quantity: 4 },
        { id: 'p2', name: 'Hair Mask', image_urls: [], is_active: true, stock_quantity: 0 },
      ];
      const products = all.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));
      return HttpResponse.json({ success: true, products, total: products.length });
    })
  );
});

const renderShop = (route = '/shop') => renderPage(<Shop />, [productApi], { route });

describe('Shop: categories', () => {
  it('lists categories in order with product counts, and blocks deleting one with products', async () => {
    const user = userEvent.setup();
    renderShop();
    const hair = (await screen.findByText('Hair Care')).closest('li');
    expect(within(hair).getByText('3 products')).toBeInTheDocument();

    await user.click(within(hair).getByRole('button', { name: 'Actions for Hair Care' }));
    expect(screen.getByRole('menuitem', { name: /Delete \(move its products first\)/ })).toBeDisabled();
  });

  it('deletes an empty category after confirmation', async () => {
    const user = userEvent.setup();
    renderShop();
    const makeup = (await screen.findByText('Makeup')).closest('li');
    await user.click(within(makeup).getByRole('button', { name: 'Actions for Makeup' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await answerConfirm(user, 'Delete Makeup?', 'Delete category');

    await waitFor(() => expect(requests).toContainEqual({ method: 'DELETE', url: 'shop/admin/categories/c2', body: null }));
  });

  it('sends the whole new order when a category is moved', async () => {
    const user = userEvent.setup();
    renderShop();
    await user.click(await screen.findByRole('button', { name: 'Move Makeup up' }));

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      method: 'PUT',
      url: 'shop/admin/categories/reorder',
      body: { orders: [{ id: 'c2', sort_order: 0 }, { id: 'c1', sort_order: 1 }] },
    });
    // The new order shows before the server answers.
    const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(rows[0]).toContain('Makeup');
  });

  it('puts the old order back when the server refuses the new one', async () => {
    server.use(
      http.put(`${SHOP}/categories/reorder`, () =>
        HttpResponse.json({ detail: 'Reorder failed' }, { status: 500 })
      )
    );
    const user = userEvent.setup();
    renderShop();
    await user.click(await screen.findByRole('button', { name: 'Move Makeup up' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(screen.getAllByRole('listitem')[0].textContent).toContain('Hair Care'));
  });

  it('renames with only the name, warning that its products move too', async () => {
    const user = userEvent.setup();
    renderShop();
    const hair = (await screen.findByText('Hair Care')).closest('li');
    await user.click(within(hair).getByRole('button', { name: 'Edit' }));

    const name = screen.getByLabelText('Name *');
    await user.clear(name);
    await user.type(name, 'Haircare');
    expect(screen.getByText('Saving renames it on its 3 products too.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() =>
      expect(requests).toContainEqual({ method: 'PUT', url: 'shop/admin/categories/c1', body: { name: 'Haircare' } })
    );
  });
});

describe('Shop: collections', () => {
  it('shows each collection as shoppers see it now, with a ticking flash-deal countdown', async () => {
    renderShop('/shop?tab=collections');
    const row = async (title) => (await screen.findByText(title)).closest('li');

    const flash = await row('Weekend flash deal');
    expect(within(flash).getByText('Live')).toBeInTheDocument();
    expect(within(flash).getByText(/^Ends in 4h 59m|^Ends in 5h 00m/)).toBeInTheDocument();
    expect(within(flash).getByText('20% off')).toBeInTheDocument();
    expect(within(await row('Summer skin')).getByText('Scheduled')).toBeInTheDocument();
    expect(within(await row('Diwali picks')).getByText('Ended')).toBeInTheDocument();

    const hidden = await row('Bulk-buy');
    expect(within(hidden).getByText('Hidden')).toBeInTheDocument();
    expect(within(hidden).getByText('B2B buyers')).toBeInTheDocument();
    expect(within(hidden).getByText('No products: not shown')).toBeInTheDocument();
  });

  it('will not save a flash deal without an end, and sends nothing', async () => {
    const user = userEvent.setup();
    renderShop('/shop?tab=collections');
    await user.click(await screen.findByRole('button', { name: '+ Add Collection' }));

    await user.type(screen.getByLabelText('Title *'), 'Midnight sale');
    await user.selectOptions(screen.getByLabelText('Kind'), 'flash_deal');
    await user.click(screen.getByRole('button', { name: 'Add Collection' }));

    expect(await screen.findByText('A flash deal needs an end: it drives the countdown')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('will not save a flash deal without a discount, then sends the one entered', async () => {
    const user = userEvent.setup();
    renderShop('/shop?tab=collections');
    const flash = (await screen.findByText('Weekend flash deal')).closest('li');
    await user.click(within(flash).getByRole('button', { name: 'Edit' }));

    await user.clear(screen.getByLabelText('Discount % *'));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(await screen.findByText('Enter a discount between 1 and 90%')).toBeInTheDocument();
    expect(requests).toHaveLength(0);

    await user.type(screen.getByLabelText('Discount % *'), '25');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0].body).toMatchObject({ kind: 'flash_deal', discount_percent: 25 });
  });

  it('creates a collection, then saves its products in the order picked', async () => {
    const user = userEvent.setup();
    renderShop('/shop?tab=collections');
    await user.click(await screen.findByRole('button', { name: '+ Add Collection' }));

    await user.type(screen.getByLabelText('Title *'), 'Hair fall care');
    await user.selectOptions(screen.getByLabelText('Shown to'), 'retail');
    await user.type(screen.getByLabelText('Find products to add'), 'hair');
    await user.click(await screen.findByRole('button', { name: 'Add Hair Serum' }));
    await user.click(screen.getByRole('button', { name: 'Add Hair Mask' }));
    expect(screen.getByText('Out of stock: not shown')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move Hair Mask up' }));
    await user.click(screen.getByRole('button', { name: 'Add Collection' }));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[0]).toEqual({
      method: 'POST',
      url: 'shop/admin/collections',
      body: { title: 'Hair fall care', kind: 'row', audience: 'retail', is_active: true },
    });
    expect(requests[1]).toEqual({
      method: 'PUT',
      url: 'shop/admin/collections/new/items',
      body: { product_ids: ['p2', 'p1'] },
    });
    expect(toast.success).toHaveBeenCalledWith('Collection added');
  });
});
