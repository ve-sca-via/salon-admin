/**
 * Contract tests for the admin notification-campaign client (notificationApi.js)
 * against a mocked backend (MSW): URL, method, params and body for each call.
 * Paired with backend/tests/test_notification_campaigns_mocked.py.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { http, HttpResponse } from 'msw';

import { server } from '../../test/mswServer';
import { notificationApi } from './notificationApi';

const BASE = 'http://localhost:8000/api/v1';
const ADMIN = `${BASE}/notifications/admin`;

let store;
beforeEach(() => {
  store = configureStore({
    reducer: { [notificationApi.reducerPath]: notificationApi.reducer },
    middleware: (getDefault) => getDefault().concat(notificationApi.middleware),
  });
});

const run = (endpoint, arg) => store.dispatch(notificationApi.endpoints[endpoint].initiate(arg));

describe('notificationApi', () => {
  it('lists campaigns with page, page_size and status', async () => {
    let url;
    server.use(
      http.get(`${ADMIN}/campaigns`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ success: true, campaigns: [], total: 0, page: 2, page_size: 10 });
      }),
    );
    await run('getCampaigns', { page: 2, pageSize: 10, status: 'sent' });
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('page_size')).toBe('10');
    expect(url.searchParams.get('status')).toBe('sent');
  });

  it('omits status when listing everything', async () => {
    let url;
    server.use(
      http.get(`${ADMIN}/campaigns`, ({ request }) => {
        url = new URL(request.url);
        return HttpResponse.json({ success: true, campaigns: [], total: 0, page: 1, page_size: 20 });
      }),
    );
    await run('getCampaigns', {});
    expect(url.searchParams.has('status')).toBe(false);
  });

  it('previews an audience by POSTing {filters}', async () => {
    let body;
    server.use(
      http.post(`${ADMIN}/audience/preview`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ success: true, matched: 12, reachable: 5 });
      }),
    );
    const res = await run('previewAudience', { cities: ['Lucknow'] });
    expect(body).toEqual({ filters: { cities: ['Lucknow'] } });
    expect(res.data).toMatchObject({ matched: 12, reachable: 5 });
  });

  it('creates, updates and deletes', async () => {
    const seen = [];
    server.use(
      http.post(`${ADMIN}/campaigns`, async ({ request }) => {
        seen.push(['POST', await request.json()]);
        return HttpResponse.json({ success: true, campaign: { id: 'c1' } }, { status: 201 });
      }),
      http.put(`${ADMIN}/campaigns/c1`, async ({ request }) => {
        seen.push(['PUT', await request.json()]);
        return HttpResponse.json({ success: true, campaign: { id: 'c1' } });
      }),
      http.delete(`${ADMIN}/campaigns/c1`, () => {
        seen.push(['DELETE']);
        return HttpResponse.json({ success: true, message: 'Draft deleted', campaign_id: 'c1' });
      }),
    );
    await run('createCampaign', { title: 't', body: 'b', action: { type: 'home' }, filters: {} });
    await run('updateCampaign', { campaignId: 'c1', data: { title: 'T2' } });
    await run('deleteCampaign', 'c1');
    expect(seen).toEqual([
      ['POST', { title: 't', body: 'b', action: { type: 'home' }, filters: {} }],
      ['PUT', { title: 'T2' }],
      ['DELETE'],
    ]);
  });

  it('sends, schedules, unschedules and test-sends', async () => {
    const seen = [];
    const ok = (campaign) => HttpResponse.json({ success: true, campaign });
    server.use(
      http.post(`${ADMIN}/campaigns/c1/send`, () => {
        seen.push('send');
        return HttpResponse.json({ success: true, campaign: { id: 'c1', status: 'sending' } }, { status: 202 });
      }),
      http.post(`${ADMIN}/campaigns/c1/schedule`, async ({ request }) => {
        seen.push(['schedule', await request.json()]);
        return ok({ id: 'c1', status: 'scheduled' });
      }),
      http.post(`${ADMIN}/campaigns/c1/unschedule`, () => {
        seen.push('unschedule');
        return ok({ id: 'c1', status: 'draft' });
      }),
      http.post(`${ADMIN}/campaigns/c1/test`, async ({ request }) => {
        seen.push(['test', await request.json()]);
        return HttpResponse.json({ success: true, message: 'Test sent to 1 device(s)', devices: 1 });
      }),
    );
    await run('sendCampaign', 'c1');
    await run('scheduleCampaign', { campaignId: 'c1', scheduledAt: '2030-01-01T05:00:00.000Z' });
    await run('unscheduleCampaign', 'c1');
    await run('testSendCampaign', { campaignId: 'c1', email: 'me@example.com' });
    expect(seen).toEqual([
      'send',
      ['schedule', { scheduled_at: '2030-01-01T05:00:00.000Z' }],
      'unschedule',
      ['test', { email: 'me@example.com' }],
    ]);
  });

  it('exposes the image upload endpoint', () => {
    // Multipart bodies don't round-trip through MSW under jsdom (the request
    // never settles), so - as with bannerApi - only the endpoint's presence is
    // asserted. The route itself is gated + tested in the backend suite.
    expect(notificationApi.endpoints.uploadNotificationImage).toBeDefined();
  });
});
