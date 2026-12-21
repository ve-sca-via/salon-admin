// App Configuration
export const APP_NAME = import.meta.env.VITE_APP_NAME || 'Salon Admin Panel';
export const ADMIN_EMAIL_DOMAIN = import.meta.env.VITE_ADMIN_EMAIL_DOMAIN || '@admin.com';

// User Roles - Based on Database Schema
export const ROLES = {
  ADMIN: 'admin',                          // Admin users (cannot create other admins)
  RELATIONSHIP_MANAGER: 'relationship_manager',  // Field agents/RM (can be created by admin)
  VENDOR: 'vendor',                        // Salon owners/vendors
  REGULAR_BUYER: 'regular_buyer',          // B2B product buyers (created on RM-request approval)
  CUSTOMER: 'customer'                     // Regular customers (can be created by admin)
};

// Role Labels for Display
export const ROLE_LABELS = {
  admin: 'Admin',
  relationship_manager: 'Relationship Manager',
  vendor: 'Vendor',
  regular_buyer: 'Business Buyer',
  customer: 'Customer'
};

// Roles that admin can create (admin cannot create other admins)
export const CREATABLE_ROLES = [ROLES.RELATIONSHIP_MANAGER];

// Appointment Statuses.
// These must stay in step with the backend's `booking_status` Postgres enum --
// filtering by a label it doesn't have fails the query outright. There is no
// 'in_progress' state; it used to be offered here and returned a 500.
export const APPOINTMENT_STATUS = {
  PENDING: 'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show'
};

// Payment Statuses
export const PAYMENT_STATUS = {
  PENDING: 'pending',
  PAID: 'paid',
  REFUNDED: 'refunded',
  FAILED: 'failed'
};

// Date Formats
export const DATE_FORMAT = 'MMM dd, yyyy';
export const TIME_FORMAT = 'hh:mm a';
export const DATETIME_FORMAT = 'MMM dd, yyyy hh:mm a';

// Pagination
export const ITEMS_PER_PAGE = 10;

// Chart Colors
export const CHART_COLORS = {
  primary: '#3b82f6',
  secondary: '#8b5cf6',
  success: '#10b981',
  warning: '#f59e0b',
  danger: '#ef4444',
  info: '#06b6d4'
};

/**
 * One colour per area, the same in the sidebar, tiles and page headers:
 * salons violet, bookings blue, money green, RMs amber, product orders pink.
 */
export const TONES = {
  gray: 'bg-gray-100 text-gray-600',
  violet: 'bg-violet-100 text-violet-600',
  blue: 'bg-blue-100 text-blue-600',
  emerald: 'bg-emerald-100 text-emerald-600',
  amber: 'bg-amber-100 text-amber-600',
  pink: 'bg-pink-100 text-pink-600',
  cyan: 'bg-cyan-100 text-cyan-600',
  rose: 'bg-rose-100 text-rose-600',
  indigo: 'bg-indigo-100 text-indigo-600',
  teal: 'bg-teal-100 text-teal-600',
  orange: 'bg-orange-100 text-orange-600',
  sky: 'bg-sky-100 text-sky-600',
};
