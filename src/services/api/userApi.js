/**
 * User Management API - RTK Query
 * 
 * Handles user CRUD operations for admin (customers, vendors, RMs)
 */

import { createApi } from '@reduxjs/toolkit/query/react';
import axiosBaseQuery from './baseQuery';

export const userApi = createApi({
  reducerPath: 'userApi',
  baseQuery: axiosBaseQuery(),
  tagTypes: ['Users', 'User', 'RMs', 'RecentActivity'],
  endpoints: (builder) => ({
    // Get all users
    getAllUsers: builder.query({
      query: ({ role, limit = 20, page = 1, search, is_active } = {}) => ({
        url: '/api/v1/admin/users/',
        method: 'get',
        params: {
          limit,
          page,
          ...(role && { role }),
          ...(search?.trim() && { search: search.trim() }),
          ...(is_active !== undefined && { is_active }),
        },
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ id }) => ({ type: 'Users', id })),
              { type: 'Users', id: 'LIST' },
            ]
          : [{ type: 'Users', id: 'LIST' }],
      keepUnusedDataFor: 300, // Cache for 5 minutes
      refetchOnReconnect: true,
      refetchOnMountOrArgChange: true,
    }),

    // Create user (admin)
    createUser: builder.mutation({
      query: (userData) => ({
        url: '/api/v1/admin/users/',
        method: 'post',
        data: userData,
      }),
      // Optimistically add user to cache
      async onQueryStarted(userData, { dispatch, queryFulfilled }) {
        try {
          const { data: newUser } = await queryFulfilled;
          dispatch(
            userApi.util.updateQueryData('getAllUsers', {}, (draft) => {
              if (draft?.data) {
                draft.data.unshift(newUser);
              }
            })
          );
        } catch {}
      },
      invalidatesTags: [{ type: 'Users', id: 'LIST' }, 'DashboardStats', 'RecentActivity'],
    }),

    // Update user (admin)
    updateUser: builder.mutation({
      query: ({ userId, data }) => ({
        url: `/api/v1/admin/users/${userId}`,
        method: 'put',
        data,
      }),
      // Optimistic update for instant UI feedback
      async onQueryStarted({ userId, data }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          userApi.util.updateQueryData('getAllUsers', {}, (draft) => {
            const user = draft.data?.find(u => u.id === userId);
            if (user) {
              Object.assign(user, data);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { userId }) => [
        { type: 'User', id: userId },
        { type: 'Users', id: 'LIST' },
      ],
    }),

    // Delete user (admin)
    deleteUser: builder.mutation({
      query: (userId) => ({
        url: `/api/v1/admin/users/${userId}`,
        method: 'delete',
      }),
      // Optimistically remove user from cache
      async onQueryStarted(userId, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          userApi.util.updateQueryData('getAllUsers', {}, (draft) => {
            if (draft?.data) {
              draft.data = draft.data.filter(u => u.id !== userId);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: [{ type: 'Users', id: 'LIST' }, 'DashboardStats'],
    }),

    // Get all RMs
    getAllRMs: builder.query({
      query: ({ limit = 50, offset = 0 } = {}) => ({
        url: '/api/v1/admin/rms',
        method: 'get',
        params: { limit, offset },
      }),
      providesTags: ['RMs'],
      keepUnusedDataFor: 300,
    }),

    // One RM with their salons, submitted requests and score history.
    getRMOverview: builder.query({
      query: (rmId) => ({ url: `/api/v1/admin/rms/${rmId}`, method: 'get' }),
      transformResponse: (res) => res.data,
      providesTags: ['RMs'],
    }),

    // Update RM profile (admin)
    updateRMProfile: builder.mutation({
      query: ({ rmId, data }) => ({
        url: `/api/v1/admin/rms/${rmId}`,
        method: 'put',
        data,
      }),
      invalidatesTags: ['RMs', { type: 'Users', id: 'LIST' }],
    }),

    // Move all of an RM's salons to another active RM (audit F-24)
    reassignRMSalons: builder.mutation({
      query: ({ rmId, toRmId }) => ({
        url: `/api/v1/admin/rms/${rmId}/reassign-salons`,
        method: 'post',
        data: { to_rm_id: toRmId },
      }),
      invalidatesTags: ['RMs'],
    }),
  }),
});

export const {
  useGetAllUsersQuery,
  useCreateUserMutation,
  useUpdateUserMutation,
  useDeleteUserMutation,
  useGetAllRMsQuery,
  useGetRMOverviewQuery,
  useUpdateRMProfileMutation,
  useReassignRMSalonsMutation,
} = userApi;
