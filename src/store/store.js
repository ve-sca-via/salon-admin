import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { persistStore, persistReducer, FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER } from 'redux-persist';
import storage from 'redux-persist/lib/storage'; // localStorage
import { combineReducers } from '@reduxjs/toolkit';
import authReducer from './slices/authSlice';

// RTK Query APIs
import { adminApi } from '../services/api/adminApi';
import { salonApi } from '../services/api/salonApi';
import { userApi } from '../services/api/userApi';
import { appointmentApi } from '../services/api/appointmentApi';
import { careerApi } from '../services/api/careerApi';
import { partnerApi } from '../services/api/partnerApi';
import { serviceCategoryApi } from '../services/api/serviceCategoryApi';
import { configApi } from '../services/api/configApi';
import { productApi } from '../services/api/productApi';
import { productOrderApi } from '../services/api/productOrderApi';
import { couponApi } from '../services/api/couponApi';
import { bannerApi } from '../services/api/bannerApi';
import { blogApi } from '../services/api/blogApi';
import { featureApi } from '../services/api/featureApi';
import { notificationApi } from '../services/api/notificationApi';

// Redux Persist Configuration
const persistConfig = {
  key: 'salon-admin-root',
  version: 1,
  storage,
  // Only persist non-sensitive data
  // DO NOT persist caches containing PII (personal identifiable information)
  whitelist: [
    'auth',                // ✅ Auth state (just user role/name, no token)
    // configApi.reducerPath REMOVED - should fetch fresh to see API calls
    // salonApi.reducerPath REMOVED - was causing stale data on refresh
  ],
  // DO NOT PERSIST (contains PII or needs to be fresh):
  blacklist: [
    adminApi.reducerPath,        // Needs to be fresh (dashboard stats)
    userApi.reducerPath,         // 🔴 Contains customer emails/phones
    appointmentApi.reducerPath,  // 🔴 Contains customer booking details
    careerApi.reducerPath,       // 🔴 Contains applicant personal info
    partnerApi.reducerPath,      // 🔴 Contains partner contact info
    serviceCategoryApi.reducerPath, // Low risk but unnecessary
    salonApi.reducerPath,        // 🔴 Contains salon data - MUST be fresh after mutations
    productApi.reducerPath,      // Product catalog - must be fresh after mutations
    productOrderApi.reducerPath, // Product orders - must be fresh
    couponApi.reducerPath,       // Coupons - must be fresh after mutations
    bannerApi.reducerPath,       // Banners - must be fresh after mutations
    blogApi.reducerPath,         // Blog posts - must be fresh after mutations
    featureApi.reducerPath,      // Feature flags - a stale map would show the client a hidden feature
    notificationApi.reducerPath  // Notification campaigns - status/counts change server-side
  ],
  // Throttle writes to localStorage (better performance)
  throttle: 1000,
};

// Combine all reducers
const rootReducer = combineReducers({
  auth: authReducer,
  // RTK Query reducers
  [adminApi.reducerPath]: adminApi.reducer,
  [salonApi.reducerPath]: salonApi.reducer,
  [userApi.reducerPath]: userApi.reducer,
  [appointmentApi.reducerPath]: appointmentApi.reducer,
  [careerApi.reducerPath]: careerApi.reducer,
  [partnerApi.reducerPath]: partnerApi.reducer,
  [serviceCategoryApi.reducerPath]: serviceCategoryApi.reducer,
  [configApi.reducerPath]: configApi.reducer,
  [productApi.reducerPath]: productApi.reducer,
  [productOrderApi.reducerPath]: productOrderApi.reducer,
  [couponApi.reducerPath]: couponApi.reducer,
  [bannerApi.reducerPath]: bannerApi.reducer,
  [blogApi.reducerPath]: blogApi.reducer,
  [featureApi.reducerPath]: featureApi.reducer,
  [notificationApi.reducerPath]: notificationApi.reducer
});

// Wrap with persistReducer
const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // Ignore these action types (including redux-persist actions)
        ignoredActions: ['auth/setUser', FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        // Ignore these field paths in all actions
        ignoredActionPaths: [
          'payload.timestamp',
          'meta.arg.originalArgs', // Ignore File objects in RTK Query mutations
        ],
        // Ignore these paths in the state
        ignoredPaths: ['auth.user'],
      },
    })
      .concat(adminApi.middleware)
      .concat(salonApi.middleware)
      .concat(userApi.middleware)
      .concat(appointmentApi.middleware)
      .concat(careerApi.middleware)
      .concat(partnerApi.middleware)
      .concat(serviceCategoryApi.middleware)
      .concat(configApi.middleware)
      .concat(productApi.middleware)
      .concat(productOrderApi.middleware)
      .concat(couponApi.middleware)
      .concat(bannerApi.middleware)
      .concat(blogApi.middleware)
      .concat(featureApi.middleware)
      .concat(notificationApi.middleware)
});

// Enable refetchOnFocus/refetchOnReconnect behaviors
setupListeners(store.dispatch);

// Create persistor
export const persistor = persistStore(store);

// Expose store in development for debugging
if (import.meta.env.DEV) {
  window.store = store;
  window.persistor = persistor;
}

export default store;
