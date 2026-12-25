/**
 * Product Management API - RTK Query
 *
 * Product CRUD plus the shop's merchandising (categories and collections).
 * They share one slice because a category rename changes products and a
 * collection lists products, so their caches must invalidate together.
 */

import { createApi } from '@reduxjs/toolkit/query/react';
import axiosBaseQuery from './baseQuery';

export const productApi = createApi({
  reducerPath: 'productApi',
  baseQuery: axiosBaseQuery(),
  tagTypes: ['Products', 'Product', 'StockMovements', 'ShopCategories', 'ShopCollections'],
  endpoints: (builder) => ({

    // ========================================
    // LIST (Admin — includes inactive)
    // ========================================
    getAllProducts: builder.query({
      query: ({ category, is_featured, search, limit = 50, offset = 0 } = {}) => ({
        url: '/api/v1/products/admin/all',
        method: 'get',
        params: {
          ...(category && { category }),
          ...(is_featured !== undefined && is_featured !== null && { is_featured }),
          ...(search && { search }),
          limit,
          offset,
        },
      }),
      providesTags: (result) =>
        result?.products
          ? [
              ...result.products.map(({ id }) => ({ type: 'Products', id })),
              { type: 'Products', id: 'LIST' },
            ]
          : [{ type: 'Products', id: 'LIST' }],
      keepUnusedDataFor: 300,
      refetchOnReconnect: true,
    }),

    // ========================================
    // GET CATEGORIES (for filter dropdown)
    // ========================================
    getProductCategories: builder.query({
      query: () => ({
        url: '/api/v1/products/categories',
        method: 'get',
      }),
      providesTags: ['ShopCategories'],
      keepUnusedDataFor: 600,
    }),

    // ========================================
    // CREATE PRODUCT
    // ========================================
    createProduct: builder.mutation({
      query: (productData) => ({
        url: '/api/v1/products',
        method: 'post',
        data: productData,
      }),
      invalidatesTags: [{ type: 'Products', id: 'LIST' }, 'ShopCategories', 'ShopCollections'],
    }),

    // ========================================
    // UPDATE PRODUCT
    // ========================================
    updateProduct: builder.mutation({
      query: ({ productId, data }) => ({
        url: `/api/v1/products/${productId}`,
        method: 'put',
        data,
      }),
      // Optimistic update for instant UI feedback
      async onQueryStarted({ productId, data }, { dispatch, queryFulfilled }) {
        const patchResult = dispatch(
          productApi.util.updateQueryData('getAllProducts', undefined, (draft) => {
            const product = draft?.products?.find((p) => p.id === productId);
            if (product) {
              Object.assign(product, data);
            }
          })
        );
        try {
          await queryFulfilled;
        } catch {
          patchResult.undo();
        }
      },
      invalidatesTags: (result, error, { productId }) => [
        { type: 'Product', id: productId },
        { type: 'Products', id: 'LIST' },
        'ShopCategories',
        'ShopCollections',
      ],
    }),

    // ========================================
    // DELETE PRODUCT (soft-delete by default)
    // ========================================
    deleteProduct: builder.mutation({
      query: ({ productId, hard = false }) => ({
        url: `/api/v1/products/${productId}`,
        method: 'delete',
        params: { hard },
      }),
      invalidatesTags: [{ type: 'Products', id: 'LIST' }, 'ShopCategories', 'ShopCollections'],
    }),

    // ========================================
    // INVENTORY — stock ledger (central warehouse)
    // ========================================
    adjustStock: builder.mutation({
      query: ({ productId, change, reason, note }) => ({
        url: `/api/v1/admin/inventory/${productId}/adjust`,
        method: 'post',
        data: { change, reason, ...(note ? { note } : {}) },
      }),
      invalidatesTags: (result, error, { productId }) => [
        { type: 'Products', id: productId },
        { type: 'Products', id: 'LIST' },
        { type: 'StockMovements', id: productId },
        'ShopCollections',
      ],
    }),

    getStockMovements: builder.query({
      query: (productId) => ({
        url: `/api/v1/admin/inventory/${productId}/movements`,
        method: 'get',
      }),
      providesTags: (result, error, productId) => [{ type: 'StockMovements', id: productId }],
    }),

    // ========================================
    // UPLOAD PRODUCT IMAGE (via Supabase Storage)
    // ========================================
    uploadProductImage: builder.mutation({
      query: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return {
          url: '/api/v1/upload/cloudinary-product-image',
          method: 'post',
          data: formData,
        };
      },
    }),

    // ========================================
    // SHOP — categories (rename cascades to products)
    // ========================================
    getShopCategories: builder.query({
      query: () => ({ url: '/api/v1/shop/admin/categories', method: 'get' }),
      providesTags: ['ShopCategories'],
    }),

    createShopCategory: builder.mutation({
      query: (data) => ({ url: '/api/v1/shop/admin/categories', method: 'post', data }),
      invalidatesTags: ['ShopCategories'],
    }),

    updateShopCategory: builder.mutation({
      query: ({ categoryId, data }) => ({ url: `/api/v1/shop/admin/categories/${categoryId}`, method: 'put', data }),
      invalidatesTags: ['ShopCategories', { type: 'Products', id: 'LIST' }],
    }),

    reorderShopCategories: builder.mutation({
      query: (orders) => ({ url: '/api/v1/shop/admin/categories/reorder', method: 'put', data: { orders } }),
      invalidatesTags: ['ShopCategories'],
    }),

    deleteShopCategory: builder.mutation({
      query: (categoryId) => ({ url: `/api/v1/shop/admin/categories/${categoryId}`, method: 'delete' }),
      invalidatesTags: ['ShopCategories'],
    }),

    // ========================================
    // SHOP — collections (rows and flash deals)
    // ========================================
    getShopCollections: builder.query({
      query: () => ({ url: '/api/v1/shop/admin/collections', method: 'get' }),
      providesTags: ['ShopCollections'],
    }),

    createShopCollection: builder.mutation({
      query: (data) => ({ url: '/api/v1/shop/admin/collections', method: 'post', data }),
      invalidatesTags: ['ShopCollections'],
    }),

    updateShopCollection: builder.mutation({
      query: ({ collectionId, data }) => ({ url: `/api/v1/shop/admin/collections/${collectionId}`, method: 'put', data }),
      invalidatesTags: ['ShopCollections'],
    }),

    setShopCollectionItems: builder.mutation({
      query: ({ collectionId, productIds }) => ({
        url: `/api/v1/shop/admin/collections/${collectionId}/items`,
        method: 'put',
        data: { product_ids: productIds },
      }),
      invalidatesTags: ['ShopCollections'],
    }),

    reorderShopCollections: builder.mutation({
      query: (orders) => ({ url: '/api/v1/shop/admin/collections/reorder', method: 'put', data: { orders } }),
      invalidatesTags: ['ShopCollections'],
    }),

    deleteShopCollection: builder.mutation({
      query: (collectionId) => ({ url: `/api/v1/shop/admin/collections/${collectionId}`, method: 'delete' }),
      invalidatesTags: ['ShopCollections'],
    }),
  }),
});

export const {
  useGetAllProductsQuery,
  useGetProductCategoriesQuery,
  useCreateProductMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
  useUploadProductImageMutation,
  useAdjustStockMutation,
  useGetStockMovementsQuery,
  useGetShopCategoriesQuery,
  useCreateShopCategoryMutation,
  useUpdateShopCategoryMutation,
  useReorderShopCategoriesMutation,
  useDeleteShopCategoryMutation,
  useGetShopCollectionsQuery,
  useCreateShopCollectionMutation,
  useUpdateShopCollectionMutation,
  useSetShopCollectionItemsMutation,
  useReorderShopCollectionsMutation,
  useDeleteShopCollectionMutation,
} = productApi;
