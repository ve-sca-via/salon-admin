/**
 * Salon Management API - RTK Query
 * 
 * Handles salon approval, rejection, and management operations for admin
 */

import { createApi } from '@reduxjs/toolkit/query/react';
import axiosBaseQuery from './baseQuery';

// The server looks up related profiles by ID in one request, so ask for the
// whole directory in pages of this size rather than all at once.
const DIRECTORY_PAGE = 200;

export const salonApi = createApi({
  reducerPath: 'salonApi',
  baseQuery: axiosBaseQuery(),
  tagTypes: ['Salons', 'Salon', 'PendingSalons', 'RecentActivity'],
  endpoints: (builder) => ({
    // Get all salons (admin view)
    getAllSalons: builder.query({
      query: ({ status, limit = 50, offset = 0 } = {}) => ({
        url: '/api/v1/admin/salons',
        method: 'get',
        params: { status, limit, offset },
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ id }) => ({ type: 'Salons', id })),
              { type: 'Salons', id: 'LIST' },
            ]
          : [{ type: 'Salons', id: 'LIST' }],
      keepUnusedDataFor: 300, // Cache for 5 minutes
      refetchOnReconnect: true, // Refetch on network reconnection
    }),

    // Every salon, for screens that search and count on the client. If any page
    // fails the whole request fails: a partial list would look complete.
    getSalonDirectory: builder.query({
      queryFn: async (_arg, _api, _extraOptions, baseQuery) => {
        const salons = new Map();
        for (let offset = 0; ; offset += DIRECTORY_PAGE) {
          const { data, error } = await baseQuery({
            url: '/api/v1/admin/salons',
            method: 'get',
            params: { limit: DIRECTORY_PAGE, offset },
          });
          if (error) return { error };
          const rows = data?.data || [];
          const countBefore = salons.size;
          // By id: pages can overlap when a salon is added in between.
          rows.forEach((salon) => salons.set(salon.id, salon));
          if (rows.length < DIRECTORY_PAGE || salons.size === countBefore) break;
        }
        return { data: { data: [...salons.values()] } };
      },
      providesTags: [{ type: 'Salons', id: 'LIST' }],
      keepUnusedDataFor: 300,
      refetchOnReconnect: true,
    }),

    // One salon with its RM, bookings, product orders and activity.
    getSalonOverview: builder.query({
      query: (salonId) => ({ url: `/api/v1/admin/salons/${salonId}`, method: 'get' }),
      transformResponse: (res) => res.data,
      providesTags: (result, error, salonId) => [{ type: 'Salon', id: salonId }],
    }),

    // Get pending salons (vendor join requests)
    getPendingSalons: builder.query({
      query: ({ limit = 50, offset = 0 } = {}) => ({
        url: '/api/v1/admin/vendor-requests',
        method: 'get',
        params: { status_filter: 'pending', limit, offset },
      }),
      providesTags: ['PendingSalons'],
      keepUnusedDataFor: 300, // Cache for 5 minutes
      refetchOnReconnect: true,
    }),

    // Approve vendor request
    approveVendorRequest: builder.mutation({
      query: ({ requestId, adminNotes, customRegistrationFeeAmount }) => ({
        url: `/api/v1/admin/vendor-requests/${requestId}/approve`,
        method: 'post',
        data: {
          admin_notes: adminNotes,
          custom_registration_fee_amount:
            customRegistrationFeeAmount === '' || customRegistrationFeeAmount === undefined
              ? null
              : Number(customRegistrationFeeAmount),
        },
      }),
      // Optimistically remove from pending list
      async onQueryStarted({ requestId }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          salonApi.util.updateQueryData('getPendingSalons', {}, (draft) => {
            if (draft?.data) {
              draft.data = draft.data.filter(r => r.id !== requestId);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: ['PendingSalons', { type: 'Salons', id: 'LIST' }, 'DashboardStats', 'RecentActivity'],
    }),

    // Re-send the registration-link email for an already approved request.
    // Approval queues the email in the background, so this is how an admin
    // retries (and sees the real SMTP error) when the vendor never got it.
    resendApprovalEmail: builder.mutation({
      query: ({ requestId }) => ({
        url: `/api/v1/admin/vendor-requests/${requestId}/resend-approval-email`,
        method: 'post',
      }),
      invalidatesTags: ['RecentActivity'],
    }),

    // Reject vendor request
    rejectVendorRequest: builder.mutation({
      query: ({ requestId, adminNotes }) => ({
        url: `/api/v1/admin/vendor-requests/${requestId}/reject`,
        method: 'post',
        data: { admin_notes: adminNotes },
      }),
      // Optimistically remove from pending list
      async onQueryStarted({ requestId }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          salonApi.util.updateQueryData('getPendingSalons', {}, (draft) => {
            if (draft?.data) {
              draft.data = draft.data.filter(r => r.id !== requestId);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: ['PendingSalons', 'DashboardStats', 'RecentActivity'],
    }),

    // Update salon (admin)
    updateSalon: builder.mutation({
      query: ({ salonId, data }) => ({
        url: `/api/v1/admin/salons/${salonId}`,
        method: 'put',
        data,
      }),
      // Optimistic update for instant UI feedback
      async onQueryStarted({ salonId, data }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          salonApi.util.updateQueryData('getSalonDirectory', undefined, (draft) => {
            const salon = draft.data?.find(s => s.id === salonId);
            if (salon) {
              Object.assign(salon, data);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { salonId }) => [
        { type: 'Salon', id: salonId },
        { type: 'Salons', id: 'LIST' },
      ],
    }),

    // Delete salon (admin)
    deleteSalon: builder.mutation({
      query: (salonId) => ({
        url: `/api/v1/admin/salons/${salonId}`,
        method: 'delete',
      }),
      invalidatesTags: [{ type: 'Salons', id: 'LIST' }, 'DashboardStats'],
    }),

    // Toggle salon active status
    toggleSalonStatus: builder.mutation({
      query: ({ salonId, isActive }) => ({
        url: `/api/v1/admin/salons/${salonId}/status`,
        method: 'put',
        data: { is_active: isActive },
      }),
      // Optimistic update for instant UI feedback
      async onQueryStarted({ salonId, isActive }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          salonApi.util.updateQueryData('getSalonDirectory', undefined, (draft) => {
            const salon = draft.data?.find(s => s.id === salonId);
            if (salon) salon.is_active = isActive;
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { salonId }) => [
        { type: 'Salon', id: salonId },
        { type: 'Salons', id: 'LIST' },
        'DashboardStats',
      ],
    }),

    // Send payment reminder
    sendPaymentReminder: builder.mutation({
      query: (salonId) => ({
        url: `/api/v1/admin/salons/${salonId}/send-payment-reminder`,
        method: 'post',
      }),
      invalidatesTags: (result, error, salonId) => ['RecentActivity', { type: 'Salon', id: salonId }],
    }),
  }),
});

export const {
  useGetAllSalonsQuery,
  useGetSalonDirectoryQuery,
  useGetSalonOverviewQuery,
  useGetPendingSalonsQuery,
  useApproveVendorRequestMutation,
  useResendApprovalEmailMutation,
  useRejectVendorRequestMutation,
  useUpdateSalonMutation,
  useDeleteSalonMutation,
  useToggleSalonStatusMutation,
  useSendPaymentReminderMutation,
} = salonApi;
