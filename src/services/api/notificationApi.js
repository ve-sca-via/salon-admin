/**
 * Push Notification Campaigns API - RTK Query
 *
 * Admin side of backend/app/api/notifications.py (`/notifications/admin/*`).
 * Every route here is gated behind the `push_notifications` feature flag and
 * answers 404 until it is enabled (internal staff excepted).
 * Contract + rules: backend/docs/NOTIFICATIONS_FEATURE_PLAN.md.
 */

import { createApi } from '@reduxjs/toolkit/query/react';
import axiosBaseQuery from './baseQuery';

const ADMIN = '/api/v1/notifications/admin';

const campaignTags = (_result, _error, arg) => [
  { type: 'Campaign', id: typeof arg === 'string' ? arg : arg?.campaignId },
  { type: 'Campaigns', id: 'LIST' },
];

export const notificationApi = createApi({
  reducerPath: 'notificationApi',
  baseQuery: axiosBaseQuery(),
  tagTypes: ['Campaigns', 'Campaign'],
  endpoints: (builder) => ({
    // ---- list / read ----
    getCampaigns: builder.query({
      query: ({ page = 1, pageSize = 20, status } = {}) => ({
        url: `${ADMIN}/campaigns`,
        method: 'get',
        params: { page, page_size: pageSize, ...(status && { status }) },
      }),
      providesTags: (result) =>
        result?.campaigns
          ? [
              ...result.campaigns.map(({ id }) => ({ type: 'Campaign', id })),
              { type: 'Campaigns', id: 'LIST' },
            ]
          : [{ type: 'Campaigns', id: 'LIST' }],
    }),

    getCampaign: builder.query({
      query: (campaignId) => ({ url: `${ADMIN}/campaigns/${campaignId}`, method: 'get' }),
      providesTags: (_r, _e, campaignId) => [{ type: 'Campaign', id: campaignId }],
    }),

    /** {matched, reachable} for a filter set. Not cached across filter edits on purpose. */
    previewAudience: builder.mutation({
      query: (filters) => ({
        url: `${ADMIN}/audience/preview`,
        method: 'post',
        data: { filters },
      }),
    }),

    // ---- write ----
    createCampaign: builder.mutation({
      query: (data) => ({ url: `${ADMIN}/campaigns`, method: 'post', data }),
      invalidatesTags: [{ type: 'Campaigns', id: 'LIST' }],
    }),

    updateCampaign: builder.mutation({
      query: ({ campaignId, data }) => ({ url: `${ADMIN}/campaigns/${campaignId}`, method: 'put', data }),
      invalidatesTags: campaignTags,
    }),

    deleteCampaign: builder.mutation({
      query: (campaignId) => ({ url: `${ADMIN}/campaigns/${campaignId}`, method: 'delete' }),
      invalidatesTags: [{ type: 'Campaigns', id: 'LIST' }],
    }),

    /** 202 with status 'sending'; the backend finishes after responding - poll the campaign. */
    sendCampaign: builder.mutation({
      query: (campaignId) => ({ url: `${ADMIN}/campaigns/${campaignId}/send`, method: 'post' }),
      invalidatesTags: campaignTags,
    }),

    scheduleCampaign: builder.mutation({
      query: ({ campaignId, scheduledAt }) => ({
        url: `${ADMIN}/campaigns/${campaignId}/schedule`,
        method: 'post',
        data: { scheduled_at: scheduledAt },
      }),
      invalidatesTags: campaignTags,
    }),

    unscheduleCampaign: builder.mutation({
      query: (campaignId) => ({ url: `${ADMIN}/campaigns/${campaignId}/unschedule`, method: 'post' }),
      invalidatesTags: campaignTags,
    }),

    testSendCampaign: builder.mutation({
      query: ({ campaignId, email }) => ({
        url: `${ADMIN}/campaigns/${campaignId}/test`,
        method: 'post',
        data: { email },
      }),
    }),

    uploadNotificationImage: builder.mutation({
      query: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return { url: '/api/v1/upload/cloudinary-notification-image', method: 'post', data: formData };
      },
    }),
  }),
});

export const {
  useGetCampaignsQuery,
  useGetCampaignQuery,
  usePreviewAudienceMutation,
  useCreateCampaignMutation,
  useUpdateCampaignMutation,
  useDeleteCampaignMutation,
  useSendCampaignMutation,
  useScheduleCampaignMutation,
  useUnscheduleCampaignMutation,
  useTestSendCampaignMutation,
  useUploadNotificationImageMutation,
} = notificationApi;
