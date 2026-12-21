import { describe, it, expect } from 'vitest';
import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { Route, Routes } from 'react-router-dom';

import { server } from '../test/mswServer';
import { renderPage } from '../test/renderPage';
import { userApi } from '../services/api/userApi';
import RMDetail from './RMDetail';

const data = {
  rm: { id: 'rm1', employee_id: 'RM-001', performance_score: 30, profiles: { full_name: 'Asha Rao', email: 'asha@example.com', is_active: true } },
  salons: [{ id: 's1', business_name: 'Glow Studio', city: 'Pune', is_active: true, is_verified: true, registration_fee_paid: true }],
  requests: [
    { id: 'r1', business_name: 'Glow Studio', status: 'approved', salon_id: 's1', submitted_at: '2026-11-20T00:00:00Z', reviewed_at: '2026-11-25T00:00:00Z' },
    { id: 'r2', business_name: 'Waiting Salon', status: 'pending', salon_id: null },
    { id: 'r3', business_name: 'Turned Down', status: 'rejected', salon_id: null },
  ],
  score_history: [{ id: 'h1', action: 'approved', points: 10, description: 'Salon approved', created_at: '2026-11-25T00:00:00Z' }],
};

describe('RMDetail', () => {
  it('links approved requests and assigned salons to the salon page', async () => {
    server.use(http.get('http://localhost:8000/api/v1/admin/rms/rm1', () => HttpResponse.json({ success: true, data })));
    renderPage(<Routes><Route path="/rm-management/:rmId" element={<RMDetail />} /></Routes>, [userApi], { route: '/rm-management/rm1' });

    expect(await screen.findByRole('heading', { name: 'Asha Rao' })).toBeInTheDocument();
    const links = screen.getAllByRole('link', { name: 'Glow Studio' });
    expect(links).toHaveLength(2);
    links.forEach((link) => expect(link).toHaveAttribute('href', '/salons/s1'));
    expect(screen.queryByRole('link', { name: 'Waiting Salon' })).toBeNull();
    expect(screen.getByText('50% of decided')).toBeInTheDocument();
    expect(within(screen.getByText('Live salons').parentElement).getByText('1')).toBeInTheDocument();
    expect(screen.getByText('Salon approved')).toBeInTheDocument();
  });
});
