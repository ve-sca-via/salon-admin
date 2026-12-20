import { useState } from 'react';
import {
  useGetAllProductOrdersQuery,
  useUpdateProductOrderStatusMutation,
  useUpdateProductOrderShipmentMutation,
  useGetProductOrderEventsQuery,
  useMarkProductOrderRefundedMutation,
} from '../services/api/productOrderApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Badge, StatusBadge } from '../components/common/Badge';
import { format } from 'date-fns';
import { toast } from 'react-toastify';
import { usePagination } from '../hooks/usePagination';
import { paginateClient, buildTablePagination } from '../utils/pagination';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime, formatINR } from '../utils/format';
import { REFUND_NEEDED, isRefundOwed } from '../utils/orderStatus';
import { listState } from '../utils/listState';

// Mirrors ALLOWED_TRANSITIONS in backend product_order_service.py. `paid` is
// only ever set by the payment flow, so it is never offered here.
const NEXT_STATUSES = {
  pending: ['cancelled'],
  paid: ['shipped', 'delivered', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

const ORDER_STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'paid', label: 'Paid' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];

const FILTERS = {
  status: (value) => value === REFUND_NEEDED || ORDER_STATUS_OPTIONS.some((o) => o.value === value),
};

const STATUS_LABELS = Object.fromEntries(ORDER_STATUS_OPTIONS.map((o) => [o.value, o.label]));

// Courier events from the delivery webhook (backend delivery_webhook_service.py).
const EVENT_LABELS = {
  shipment_updated: 'Tracking details updated',
  manifested: 'Shipment booked',
  picked_up: 'Picked up by courier',
  in_transit: 'In transit',
  out_for_delivery: 'Out for delivery',
  delivery_failed: 'Delivery attempt failed',
  delivered: 'Delivered',
  rto_initiated: 'Returning to warehouse',
  rto_delivered: 'Returned to warehouse',
  shipment_cancelled: 'Shipment cancelled by courier',
  // Payment events (backend ProductOrderService._settle_payment).
  paid_after_cancel: 'Payment received after cancellation: refund it in Razorpay',
  refunded: 'Marked refunded',
};

const SOURCE_LABELS = { admin: 'Admin', delivery_webhook: 'Courier', system: 'System' };

const EMPTY_SHIPMENT = { courier_name: '', tracking_number: '', tracking_url: '' };

const describeEvent = (e) => {
  if (e.from_status && e.to_status) {
    const move = `${STATUS_LABELS[e.from_status] || e.from_status} → ${STATUS_LABELS[e.to_status] || e.to_status}`;
    const courier = e.event !== e.to_status && EVENT_LABELS[e.event];
    return courier ? `${move} · ${courier}` : move;
  }
  return EVENT_LABELS[e.event] || e.event;
};

export const ProductOrders = () => {
  const [{ status: statusFilter }, setFilters] = useUrlFilters(FILTERS);
  const setStatusFilter = (status) => setFilters({ status });
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, pageSize } = usePagination(statusFilter, search);
  const confirm = useConfirm();
  const { data: ordersData, tableProps } = listState(useGetAllProductOrdersQuery());
  const [updateOrderStatus, { isLoading: isUpdatingStatus }] = useUpdateProductOrderStatusMutation();
  const [updateShipment, { isLoading: isSavingShipment }] = useUpdateProductOrderShipmentMutation();
  const [markRefunded, { isLoading: isMarkingRefunded }] = useMarkProductOrderRefundedMutation();
  const [refundReference, setRefundReference] = useState('');

  const orders = ordersData || [];

  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [shipment, setShipment] = useState(EMPTY_SHIPMENT);
  const [restock, setRestock] = useState(true);
  const { data: events = [] } = useGetProductOrderEventsQuery(selectedOrder?.id, {
    skip: !isViewModalOpen || !selectedOrder?.id,
  });

  const handleViewOrder = (order) => {
    setSelectedOrder(order);
    setNewStatus(order.status);
    setShipment({
      courier_name: order.courier_name || '',
      tracking_number: order.tracking_number || '',
      tracking_url: order.tracking_url || '',
    });
    setRestock(true);
    setRefundReference('');
    setIsViewModalOpen(true);
  };

  /** Only the filled-in shipment fields (blank = leave as is). */
  const shipmentPayload = () =>
    Object.fromEntries(
      Object.entries(shipment)
        .map(([k, v]) => [k, v.trim()])
        .filter(([, v]) => v !== '')
    );

  const confirmCancel = () => {
    const isPaid = selectedOrder.payment_status === 'completed';
    const amount = `₹${selectedOrder.total_amount.toLocaleString('en-IN')}`;
    return confirm({
      title: `Cancel order ${selectedOrder.order_number}?`,
      message: `Order ${selectedOrder.order_number} for ${amount} will be cancelled. This cannot be undone.`,
      details: isPaid && [
        restock ? 'The items go back into stock.' : 'The items do not go back into stock.',
        `This does not refund the customer. You must refund ${amount} in Razorpay, then mark it refunded here.`,
      ],
      confirmLabel: 'Cancel order',
      cancelLabel: 'Keep order',
      tone: 'danger',
    });
  };

  const confirmDelivered = () =>
    confirm({
      title: `Mark order ${selectedOrder.order_number} as delivered?`,
      message: 'This is final and the customer may be notified.',
      confirmLabel: 'Mark delivered',
    });

  const handleUpdateStatus = async () => {
    if (newStatus === 'cancelled' && !(await confirmCancel())) return;
    if (newStatus === 'delivered' && !(await confirmDelivered())) return;
    try {
      const res = await updateOrderStatus({
        orderId: selectedOrder.id,
        status: newStatus,
        ...(newStatus === 'shipped' || newStatus === 'delivered' ? shipmentPayload() : {}),
        ...(newStatus === 'cancelled' ? { restock } : {}),
      }).unwrap();
      toast.success(
        res?.stock_restored
          ? 'Order cancelled — items returned to stock'
          : 'Order status updated successfully'
      );
      if (res?.refund_required) {
        toast.warn('This order was paid. Refund the customer from the Razorpay dashboard.', {
          autoClose: false,
        });
      }
      setIsViewModalOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update order status'));
    }
  };

  const handleMarkRefunded = async () => {
    const confirmed = await confirm({
      title: `Mark order ${selectedOrder.order_number} as refunded?`,
      message:
        'Do this only after the refund has gone through in the Razorpay dashboard. This does not send any money.',
      confirmLabel: 'Mark refunded',
    });
    if (!confirmed) return;
    try {
      const res = await markRefunded({
        orderId: selectedOrder.id,
        refund_reference: refundReference.trim() || undefined,
      }).unwrap();
      setSelectedOrder((prev) => ({ ...prev, ...res.order }));
      toast.success('Refund recorded');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to record the refund'));
    }
  };

  const handleSaveShipment = async () => {
    try {
      const res = await updateShipment({ orderId: selectedOrder.id, ...shipmentPayload() }).unwrap();
      setSelectedOrder((prev) => ({ ...prev, ...res.order }));
      toast.success('Tracking details saved');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to save tracking details'));
    }
  };

  const matchesSearch = (order) => {
    const text = search.trim().toLowerCase();
    if (!text) return true;
    const { full_name, phone } = order.profiles || {};
    // Phones are stored as +91…, and people type them with spaces.
    const digits = text.replace(/[\s-]/g, '');
    return (
      [order.order_number, full_name].some((value) => value?.toLowerCase().includes(text)) ||
      Boolean(phone?.includes(digits))
    );
  };
  const matchesStatus = (order) =>
    statusFilter === REFUND_NEEDED ? isRefundOwed(order) : !statusFilter || order.status === statusFilter;
  const filteredOrders = orders.filter((order) => matchesStatus(order) && matchesSearch(order));
  const refundCount = orders.filter(isRefundOwed).length;
  const hasFilters = Boolean(statusFilter || search.trim());
  const clearFilters = () => {
    setStatusFilter('');
    setSearch('');
  };

  const paginatedOrders = paginateClient(filteredOrders, currentPage, pageSize);
  const tablePagination = buildTablePagination(
    currentPage,
    filteredOrders.length,
    pageSize
  );

  const nextStatuses = selectedOrder ? NEXT_STATUSES[selectedOrder.status] || [] : [];
  const statusOptions = selectedOrder
    ? [selectedOrder.status, ...nextStatuses].map((v) => ({
        value: v,
        label: v === selectedOrder.status ? `${STATUS_LABELS[v] || v} (current)` : STATUS_LABELS[v] || v,
      }))
    : [];
  const isShippedOrDelivered = ['shipped', 'delivered'].includes(selectedOrder?.status);
  const showShipmentFields = selectedOrder && (newStatus === 'shipped' || isShippedOrDelivered);
  const canSaveShipmentOnly = selectedOrder && newStatus === selectedOrder.status && isShippedOrDelivered;

  const columns = [
    {
      header: 'Order',
      mobile: 'title',
      cell: (row) => (
        <div>
          <div className="font-medium text-gray-900">{row.order_number}</div>
          <div className="text-sm text-gray-500">{formatDateTime(row.created_at)}</div>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (row) => (
        <div>
          <StatusBadge status={row.status} />
          {isRefundOwed(row) && (
            <div className="mt-1">
              <Badge variant="danger" size="sm">Refund needed</Badge>
            </div>
          )}
          {row.payment_status === 'refunded' && (
            <div className="mt-1">
              <Badge variant="default" size="sm">Refunded</Badge>
            </div>
          )}
          {row.tracking_number && (
            <div className="mt-1 text-xs text-gray-500">AWB {row.tracking_number}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Customer',
      mobile: 'wide',
      maxWidth: 'clamp(11rem, 20vw, 24rem)',
      title: (row) => [row.profiles?.full_name, row.profiles?.phone].filter(Boolean).join(', '),
      cell: (row) => {
        const profile = row.profiles || {};
        const role = profile.user_role || 'customer';

        const roleConfig = {
          vendor: { variant: 'success', label: 'Vendor' },
          regular_buyer: { variant: 'primary', label: 'Regular Buyer' },
          relationship_manager: { variant: 'info', label: 'RM' },
          admin: { variant: 'danger', label: 'Admin' },
          customer: { variant: 'default', label: 'User' },
        };

        const config = roleConfig[role] || roleConfig.customer;

        return (
          <div className="flex items-center gap-3">
            <div className="flex-1 min-w-0">
              <div className="font-medium text-gray-900 lg:truncate">
                {profile.full_name || 'N/A'}
              </div>
              <div className="text-sm text-gray-500">
                {profile.phone || 'N/A'}
              </div>
            </div>
            <Badge variant={config.variant} size="sm">{config.label}</Badge>
          </div>
        );
      },
    },
    {
      header: 'Amount',
      cell: (row) => (
        <div className="font-medium text-gray-900">
          {formatINR(row.total_amount)}
        </div>
      ),
    },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (row) => (
        <div className="flex">
          <Button size="sm" variant="outline" onClick={() => handleViewOrder(row)}>
            View & Update
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Product Orders" subtitle="View and manage customer product orders" />

      <Card flush>
        <div className="mb-3 flex gap-2 md:gap-4 lg:mb-6">
          <Input
            type="search"
            aria-label="Search orders"
            placeholder="Order number, name or phone"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="md:max-w-96"
          />
          <div className="w-36 shrink-0 md:w-52">
          <Select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: '', label: 'All Statuses' },
              { value: REFUND_NEEDED, label: ordersData ? `Refund needed (${refundCount})` : 'Refund needed' },
              ...ORDER_STATUS_OPTIONS
            ]}
          />
          </div>
        </div>

        <Table
          columns={columns}
          data={paginatedOrders}
          {...tableProps}
          pagination={tablePagination}
          onPageChange={onPageChange}
          emptyText={hasFilters ? 'No orders match your filters' : 'No product orders yet'}
          onClearFilters={hasFilters ? clearFilters : undefined}
        />
      </Card>

      {/* View/Edit Modal */}
      <Modal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        title={selectedOrder ? `Order ${selectedOrder.order_number}` : 'Order Details'}
        size="lg"
        initialFocus="dialog"
        isBusy={isUpdatingStatus || isSavingShipment || isMarkingRefunded}
        footer={
          <div className="form-actions">
            <ModalCloseButton>Close</ModalCloseButton>
            {canSaveShipmentOnly ? (
              <Button variant="primary" onClick={handleSaveShipment} disabled={isSavingShipment}>
                {isSavingShipment ? 'Saving...' : 'Save Tracking'}
              </Button>
            ) : (
              <Button
                variant="primary"
                onClick={handleUpdateStatus}
                disabled={!selectedOrder || newStatus === selectedOrder.status || isUpdatingStatus}
              >
                {isUpdatingStatus ? 'Updating...' : 'Update Status'}
              </Button>
            )}
          </div>
        }
      >
        {selectedOrder && (
          <div className="space-y-4 lg:space-y-6">
            <div className="info-grid">
              <div>
                <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Customer Info</h4>
                <div className="flex flex-wrap items-center gap-x-2 mt-1">
                  <p className="text-sm font-semibold">{selectedOrder.profiles?.full_name}</p>
                  {selectedOrder.profiles?.user_role && (
                    <Badge
                      variant={
                        selectedOrder.profiles.user_role === 'vendor' ? 'success' :
                        selectedOrder.profiles.user_role === 'regular_buyer' ? 'primary' :
                        selectedOrder.profiles.user_role === 'relationship_manager' ? 'info' :
                        selectedOrder.profiles.user_role === 'admin' ? 'danger' : 'default'
                      }
                      size="sm"
                    >
                      {selectedOrder.profiles.user_role === 'customer' ? 'User' : selectedOrder.profiles.user_role.replace('_', ' ')}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-gray-600">{selectedOrder.profiles?.phone}</p>
              </div>
              <div>
                <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Shipping Address</h4>
                <div className="mt-1 text-sm text-gray-600">
                  {typeof selectedOrder.shipping_address === 'object' && selectedOrder.shipping_address !== null ? (
                    <>
                      <p>{selectedOrder.shipping_address.street || ''}</p>
                      <p>
                        {selectedOrder.shipping_address.city || ''}, {selectedOrder.shipping_address.state || ''} {selectedOrder.shipping_address.postal_code || ''}
                      </p>
                      <p>{selectedOrder.shipping_address.country || ''}</p>
                      {selectedOrder.shipping_address.phone && (
                        <p className="mt-1 text-xs text-gray-500 italic">Contact: {selectedOrder.shipping_address.phone}</p>
                      )}
                    </>
                  ) : (
                    <p className="whitespace-pre-wrap">{selectedOrder.shipping_address || 'N/A'}</p>
                  )}
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Order Items</h4>
              <div className="border rounded-lg overflow-hidden">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-2 sm:px-4 py-2 text-left text-xs font-medium text-gray-500">Product</th>
                      <th className="px-2 sm:px-4 py-2 text-right text-xs font-medium text-gray-500">Qty</th>
                      <th className="px-2 sm:px-4 py-2 text-right text-xs font-medium text-gray-500">Price</th>
                      <th className="px-2 sm:px-4 py-2 text-right text-xs font-medium text-gray-500">Total</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {selectedOrder.items?.map((item, index) => (
                      <tr key={index}>
                        <td className="px-2 sm:px-4 py-2 text-sm text-gray-900 wrap-anywhere">{item.product_name}</td>
                        <td className="px-2 sm:px-4 py-2 text-sm text-right text-gray-900">{item.quantity}</td>
                        <td className="px-2 sm:px-4 py-2 text-sm text-right text-gray-900">₹{item.unit_price}</td>
                        <td className="px-2 sm:px-4 py-2 text-sm text-right text-gray-900">₹{item.total_price}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50">
                    <tr>
                      <td colSpan="3" className="px-2 sm:px-4 py-2 text-right text-sm font-bold">Total Amount</td>
                      <td className="px-2 sm:px-4 py-2 text-right text-sm font-bold">₹{selectedOrder.total_amount}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="bg-blue-50 p-3 sm:p-4 rounded-lg space-y-4">
              {nextStatuses.length > 0 ? (
                <Select
                  label="Update Order Status"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  options={statusOptions}
                />
              ) : (
                <p className="text-sm text-gray-700">
                  This order is <strong>{STATUS_LABELS[selectedOrder.status] || selectedOrder.status}</strong>. No further status changes.
                </p>
              )}
              {selectedOrder.status === 'pending' && (
                <p className="text-xs text-gray-600">
                  Awaiting payment. It becomes Paid automatically once the payment goes through.
                </p>
              )}

              {showShipmentFields && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Courier"
                    value={shipment.courier_name}
                    onChange={(e) => setShipment((s) => ({ ...s, courier_name: e.target.value }))}
                    placeholder="e.g. Delhivery, own rider"
                    maxLength={100}
                  />
                  <Input
                    label="Tracking / AWB no."
                    value={shipment.tracking_number}
                    onChange={(e) => setShipment((s) => ({ ...s, tracking_number: e.target.value }))}
                    maxLength={100}
                  />
                  <Input
                    label="Tracking link"
                    value={shipment.tracking_url}
                    onChange={(e) => setShipment((s) => ({ ...s, tracking_url: e.target.value }))}
                    placeholder="https://"
                    maxLength={500}
                  />
                </div>
              )}

              {newStatus === 'cancelled' && selectedOrder.status !== 'cancelled' && selectedOrder.payment_status === 'completed' && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={restock}
                      onChange={(e) => setRestock(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300"
                    />
                    Return the items to stock
                    {selectedOrder.status === 'shipped' && ' (only if the parcel is back at the warehouse)'}
                  </label>
                  <p className="text-xs text-amber-700">
                    This order was paid. Cancelling does not refund it. Refund from the Razorpay dashboard.
                  </p>
                </div>
              )}
            </div>

            {isRefundOwed(selectedOrder) && (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 sm:p-4 space-y-3 wrap-anywhere">
                <div>
                  <h4 className="text-sm font-semibold text-red-800">Refund needed: ₹{selectedOrder.total_amount}</h4>
                  <p className="mt-1 text-xs text-red-700">
                    This order was cancelled but its payment went through
                    {selectedOrder.razorpay_payment_id && ` (${selectedOrder.razorpay_payment_id})`}.
                    Refund it in the Razorpay dashboard, then record it here.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <Input
                      label="Razorpay refund ID (optional)"
                      value={refundReference}
                      onChange={(e) => setRefundReference(e.target.value)}
                      placeholder="rfnd_..."
                      maxLength={100}
                    />
                  </div>
                  <Button variant="primary" onClick={handleMarkRefunded} disabled={isMarkingRefunded}>
                    {isMarkingRefunded ? 'Saving...' : 'Mark refunded'}
                  </Button>
                </div>
              </div>
            )}

            {selectedOrder.payment_status === 'refunded' && (
              <p className="text-sm text-gray-600">Payment refunded. See the timeline for who recorded it and when.</p>
            )}

            {events.length > 0 && (
              <div>
                <h4 className="text-sm font-medium text-gray-500 uppercase tracking-wider mb-2">Timeline</h4>
                <ol className="space-y-2 wrap-anywhere border-l border-gray-200 pl-4">
                  {events.map((e) => (
                    <li key={e.id} className="text-sm">
                      <div className="text-gray-900">{describeEvent(e)}</div>
                      <div className="text-xs text-gray-500">
                        {format(new Date(e.created_at), 'dd MMM yyyy, HH:mm')} · {SOURCE_LABELS[e.source] || e.source}
                        {e.note && ` · ${e.note}`}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
