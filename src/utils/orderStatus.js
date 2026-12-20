/** A cancelled order whose payment went through and hasn't been refunded yet. */
export const isRefundOwed = (order) => order?.status === 'cancelled' && order?.payment_status === 'completed';

/** Not an order status: a filter of its own in the status list. */
export const REFUND_NEEDED = 'refund_needed';
