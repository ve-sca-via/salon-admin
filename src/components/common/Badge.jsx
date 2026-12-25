export const Badge = ({ children, variant = 'default', size = 'md', className = '' }) => {
  const variants = {
    default: 'bg-gray-100 text-gray-800',
    primary: 'bg-blue-100 text-blue-800',
    success: 'bg-green-100 text-green-800',
    warning: 'bg-yellow-100 text-yellow-800',
    danger: 'bg-red-100 text-red-800',
    info: 'bg-cyan-100 text-cyan-800',
  };

  const sizes = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2 py-0.5 text-xs lg:px-2.5 lg:py-1 lg:text-sm',
    lg: 'px-3 py-1.5 text-base',
  };

  return (
    <span className={`inline-flex items-center font-medium rounded-full max-lg:rounded-xl ${variants[variant]} ${sizes[size]} ${className}`}>
      {children}
    </span>
  );
};

// Every status in the panel, so the same word has the same colour on every page.
// Active is green and inactive is grey everywhere.
const STATUSES = {
  // Accounts, salons, catalogue
  active: { variant: 'success', label: 'Active' },
  inactive: { variant: 'default', label: 'Inactive' },
  suspended: { variant: 'danger', label: 'Suspended' },
  verified: { variant: 'success', label: 'Verified' },
  not_verified: { variant: 'warning', label: 'Not Verified' },
  // Bookings and orders
  pending: { variant: 'warning', label: 'Pending' },
  confirmed: { variant: 'info', label: 'Confirmed' },
  in_progress: { variant: 'primary', label: 'In Progress' },
  completed: { variant: 'success', label: 'Completed' },
  cancelled: { variant: 'danger', label: 'Cancelled' },
  no_show: { variant: 'default', label: 'No Show' },
  paid: { variant: 'success', label: 'Paid' },
  unpaid: { variant: 'danger', label: 'Unpaid' },
  shipped: { variant: 'info', label: 'Shipped' },
  delivered: { variant: 'success', label: 'Delivered' },
  refund_needed: { variant: 'danger', label: 'Refund needed' },
  refunded: { variant: 'default', label: 'Refunded' },
  failed: { variant: 'danger', label: 'Failed' },
  // Career applications, partner requests, pending salons
  new: { variant: 'warning', label: 'New' },
  contacted: { variant: 'primary', label: 'Contacted' },
  under_review: { variant: 'primary', label: 'Under Review' },
  shortlisted: { variant: 'success', label: 'Shortlisted' },
  interview_scheduled: { variant: 'info', label: 'Interview Scheduled' },
  hired: { variant: 'success', label: 'Hired' },
  approved: { variant: 'success', label: 'Approved' },
  rejected: { variant: 'danger', label: 'Rejected' },
  // Blog posts, campaigns, coupons
  draft: { variant: 'default', label: 'Draft' },
  scheduled: { variant: 'info', label: 'Scheduled' },
  live: { variant: 'success', label: 'Live' },
  archived: { variant: 'danger', label: 'Archived' },
  sending: { variant: 'warning', label: 'Sending…' },
  sent: { variant: 'success', label: 'Sent' },
  expired: { variant: 'warning', label: 'Expired' },
  // Shop collections
  ended: { variant: 'default', label: 'Ended' },
  hidden: { variant: 'default', label: 'Hidden' },
  // Feature flags
  internal: { variant: 'warning', label: 'Internal' },
  enabled: { variant: 'success', label: 'Enabled' },
  disabled: { variant: 'danger', label: 'Disabled' },
};

/** `label` overrides the text where a page has its own word for a stored value. */
export const StatusBadge = ({ status, label, size, className }) => {
  const config = STATUSES[status] || { variant: 'default', label: status };

  return (
    <Badge variant={config.variant} size={size} className={className}>
      {label || config.label}
    </Badge>
  );
};
