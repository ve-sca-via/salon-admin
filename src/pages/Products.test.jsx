/**
 * Saving the product edit form, against a mocked backend (MSW).
 *
 * An emptied optional field has to be sent as null: leaving it out means "keep
 * it", so a removed discount price used to stay live behind a success toast.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';

import { server } from '../test/mswServer';
import { productApi } from '../services/api/productApi';
import * as ProductsPage from './Products';

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

const Products = ProductsPage.default || ProductsPage.Products;
const BASE = 'http://localhost:8000/api/v1/products';

const product = {
  id: 'p1',
  name: 'Hair Serum',
  description: 'Long text',
  short_description: null,
  price: 1000,
  discount_price: 800,
  discount_percentage: 20,
  b2b_discount_price: 700,
  b2b_discount_percentage: 30,
  sku: 'SKU-1',
  category: 'hair-care',
  brand: 'Lubist',
  image_urls: [],
  stock_quantity: 5,
  is_active: true,
  is_featured: false,
  tags: ['hair'],
  weight: null,
};

let saved;

beforeEach(() => {
  saved = null;
  server.use(
    http.get(`${BASE}/admin/all`, () =>
      HttpResponse.json({ success: true, products: [product], count: 1, total: 1 })
    ),
    http.get(`${BASE}/categories`, () => HttpResponse.json({ success: true, categories: [] })),
    http.put(`${BASE}/p1`, async ({ request }) => {
      saved = await request.json();
      return HttpResponse.json({ success: true, product });
    })
  );
});

async function openEdit(user) {
  const store = configureStore({
    reducer: { [productApi.reducerPath]: productApi.reducer },
    middleware: (getDefault) => getDefault().concat(productApi.middleware),
  });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <Products />
      </MemoryRouter>
    </Provider>
  );
  await screen.findByText('Hair Serum');
  await user.click(screen.getByText('Hair Serum'));
}

describe('editing a product', () => {
  it('sends null for optional fields the admin emptied', async () => {
    const user = userEvent.setup();
    await openEdit(user);

    await user.clear(screen.getByLabelText('Discount Price (₹)'));
    await user.clear(screen.getByLabelText('SKU'));
    await user.clear(screen.getByLabelText('Tags (comma-separated)'));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved).toMatchObject({
      discount_price: null,
      sku: null,
      tags: null,
      // untouched fields keep their values
      name: 'Hair Serum',
      price: 1000,
      b2b_discount_price: 700,
      brand: 'Lubist',
    });
  });
});

describe('card badge', () => {
  it('previews the badge on the shop card while typing, and saves it', async () => {
    const user = userEvent.setup();
    await openEdit(user);

    await user.type(screen.getByLabelText('Card badge'), 'Salon favourite');
    const preview = screen.getByRole('figure', { name: 'Shop card preview' });
    expect(preview).toHaveTextContent('Salon favourite');
    expect(preview).toHaveTextContent('20% off');

    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved.badge_label).toBe('Salon favourite');
  });

  it('sends null when the badge is emptied', async () => {
    product.badge_label = 'New';
    const user = userEvent.setup();
    await openEdit(user);

    await user.clear(screen.getByLabelText('Card badge'));
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    await waitFor(() => expect(saved).not.toBeNull());
    expect(saved.badge_label).toBeNull();
    delete product.badge_label;
  });
});
