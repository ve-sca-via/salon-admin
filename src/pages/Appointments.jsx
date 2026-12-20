import { useState } from 'react';
import { useGetAllAppointmentsQuery } from '../services/api/appointmentApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { StatusBadge } from '../components/common/Badge';
import { format } from 'date-fns';
import { APPOINTMENT_STATUS } from '../config/constants';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { usePagination } from '../hooks/usePagination';
import { IST, formatINR } from '../utils/format';
import { listState } from '../utils/listState';
import { buildEstimatedPagination } from '../utils/pagination';

// Bookings are made for salon (Indian) dates, whatever time zone the admin is in.
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: IST });

const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const FILTERS = {
  status: (value) => Object.values(APPOINTMENT_STATUS).includes(value),
  date_from: isDate,
  date_to: isDate,
};

const salonNameOf = (row) =>
  row.salons?.business_name ||
  row.salon?.business_name ||
  row.salon_name ||
  row.salons?.name ||
  row.salon?.name ||
  (row.salon_id ? `Salon #${row.salon_id}` : 'N/A');

export const Appointments = () => {
  const [{ status: statusFilter, date_from: dateFrom, date_to: dateTo }, setFilters] = useUrlFilters(FILTERS);
  const { currentPage, onPageChange, page, pageSize } = usePagination(
    statusFilter,
    dateFrom,
    dateTo
  );

  const isRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const query = useGetAllAppointmentsQuery({
    status: statusFilter || undefined,
    page,
    limit: pageSize,
    date_from: dateFrom || undefined,
    date_to: dateTo || undefined,
  }, { skip: isRangeInvalid });
  const { data: appointmentsData, tableProps } = listState(query);

  const appointments = appointmentsData?.data || appointmentsData || [];
  const tablePagination = buildEstimatedPagination(currentPage, appointments, pageSize);
  const hasFilters = Boolean(statusFilter || dateFrom || dateTo);
  const clearFilters = () => setFilters({ status: '', date_from: '', date_to: '' });
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const handleView = (appointment) => {
    setSelectedAppointment(appointment);
    setIsViewModalOpen(true);
  };

  const columns = [
    {
      header: 'Customer',
      mobile: 'title',
      maxWidth: 'clamp(8rem, 13vw, 18rem)',
      title: (row) =>
        [row.profiles?.full_name || row.customer_name, row.profiles?.email || row.customer_email, row.profiles?.phone || row.customer_phone]
          .filter(Boolean)
          .join(', '),
      cell: (row) => {
        const customerName = row.profiles?.full_name || row.customer_name || 'Unknown Customer';
        const customerEmail = row.profiles?.email || row.customer_email || '';
        const customerPhone = row.profiles?.phone || row.customer_phone || '';

        return (
          <div>
            <div className="font-medium text-gray-900">{customerName}</div>
            <div className="text-sm text-gray-500">{customerEmail || customerPhone}</div>
          </div>
        );
      },
    },
    {
      header: 'Salon',
      maxWidth: 'clamp(8rem, 13vw, 18rem)',
      title: salonNameOf,
      cell: (row) => {
        const salonName = salonNameOf(row);
        const salonCity =
          row.salons?.city || row.salon?.city || row.salon_city || row.salons?.address || '';

        return (
          <div>
            <div className="font-medium text-gray-900">{salonName}</div>
            {salonCity && <div className="text-sm text-gray-500">{salonCity}</div>}
          </div>
        );
      },
    },
    {
      header: 'Status',
      mobile: 'corner',
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: 'Date & Time',
      cell: (row) => (
        <div>
          <div className="font-medium text-gray-900">
            {format(new Date(row.booking_date), 'MMM dd, yyyy')}
          </div>
          <div className="text-sm text-gray-500">
            {row.time_slots && row.time_slots.length > 0 ? row.time_slots[0] : 'N/A'}
          </div>
        </div>
      ),
    },
    {
      header: 'Amount',
      cell: (row) => formatINR(row.final_amount || row.total_amount || 0),
    },
    {
      header: 'Actions',
      mobile: 'inline',
      cell: (row) => (
        <Button size="sm" variant="outline" onClick={() => handleView(row)}>
          View
        </Button>
      ),
    },
  ];

  const serviceList = (() => {
    const services = Array.isArray(selectedAppointment?.services)
      ? selectedAppointment.services
      : [];
    const names = services.map((s) => s.service_name || s.name).filter(Boolean);
    return names.length > 0 ? names.join(', ') : 'N/A';
  })();

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Appointments" subtitle="Manage all appointments" />

      <Card flush>
        <div className="grid grid-cols-2 gap-2 mb-3 md:flex md:items-end md:gap-3 lg:mb-6">
          <div className="max-md:col-span-2 md:w-48">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setFilters({ status: e.target.value })}
              options={[
                { value: '', label: 'All Statuses' },
                { value: APPOINTMENT_STATUS.PENDING, label: 'Pending' },
                { value: APPOINTMENT_STATUS.CONFIRMED, label: 'Confirmed' },
                { value: APPOINTMENT_STATUS.COMPLETED, label: 'Completed' },
                { value: APPOINTMENT_STATUS.CANCELLED, label: 'Cancelled' },
                { value: APPOINTMENT_STATUS.NO_SHOW, label: 'No Show' },
              ]}
            />
          </div>
          <div className="min-w-0 md:w-44">
            <Input type="date" label="From" value={dateFrom} onChange={(e) => setFilters({ date_from: e.target.value })} />
          </div>
          <div className="min-w-0 md:w-44">
            <Input type="date" label="To" value={dateTo} onChange={(e) => setFilters({ date_to: e.target.value })} />
          </div>
          <div className="flex gap-2 max-md:col-span-2">
            <Button
              variant="outline"
              onClick={() => setFilters({ date_from: today(), date_to: today() })}
            >
              Today
            </Button>
            {hasFilters && (
              <Button variant="ghost" onClick={clearFilters}>
                Clear
              </Button>
            )}
          </div>
        </div>

        {isRangeInvalid ? (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
            The From date is after the To date. Change one of them to see appointments.
          </p>
        ) : (
        <Table
          columns={columns}
          {...tableProps}
          data={appointments}
          emptyText={hasFilters ? 'No appointments match your filters' : 'No appointments yet'}
          onClearFilters={hasFilters ? clearFilters : undefined}
          pagination={tablePagination}
          onPageChange={onPageChange}
        />
        )}
      </Card>

      <Modal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        title="Appointment Details"
        footer={
          <div className="form-actions">
            <ModalCloseButton>Close</ModalCloseButton>
          </div>
        }
      >
        <div className="bg-gray-50 p-3 sm:p-4 rounded-lg wrap-anywhere">
          <div className="text-sm text-gray-600 space-y-2">
            <p>
              <strong>Customer:</strong>{' '}
              {selectedAppointment?.profiles?.full_name ||
                selectedAppointment?.customer_name ||
                'N/A'}
            </p>
            {[
              ['Email', selectedAppointment?.profiles?.email || selectedAppointment?.customer_email],
              ['Phone', selectedAppointment?.profiles?.phone || selectedAppointment?.customer_phone],
            ].map(([label, value]) => value && (
              <p key={label}>
                <strong>{label}:</strong> {value}
              </p>
            ))}
            <p>
              <strong>Service(s):</strong> {serviceList}
            </p>
            <p>
              <strong>Salon:</strong>{' '}
              {selectedAppointment ? salonNameOf(selectedAppointment) : 'N/A'}
            </p>
            <p>
              <strong>Date:</strong>{' '}
              {selectedAppointment?.booking_date &&
                format(new Date(selectedAppointment.booking_date), 'MMM dd, yyyy')}{' '}
              at{' '}
              {selectedAppointment?.time_slots?.length > 0
                ? selectedAppointment.time_slots[0]
                : 'N/A'}
            </p>
            {(() => {
              const a = selectedAppointment || {};
              const discount = Number(a.discount_amount || 0);
              const feeDiscount = Number(a.convenience_fee_discount || 0);
              const totalSavings = discount + feeDiscount;
              const hasCoupon = Boolean(a.coupon_code) && totalSavings > 0;
              const subtotal =
                a.subtotal_service_price != null
                  ? Number(a.subtotal_service_price)
                  : Number(a.service_price || 0) + discount;
              const feeBefore = Number(a.convenience_fee || 0) + feeDiscount;
              return (
                <div className="border-t border-gray-200 pt-2 mt-1 space-y-1">
                  {hasCoupon && (
                    <p className="inline-flex items-center gap-1 rounded bg-green-50 text-green-700 text-xs font-medium px-2 py-0.5">
                      🎟 Coupon {a.coupon_code} · saved ₹{totalSavings.toFixed(2)}
                    </p>
                  )}
                  {hasCoupon && discount > 0 && (
                    <>
                      <p className="flex justify-between gap-3">
                        <span>Service total</span>
                        <span className="line-through text-gray-400">₹{subtotal.toFixed(2)}</span>
                      </p>
                      <p className="flex justify-between text-green-600">
                        <span>Service discount</span>
                        <span>−₹{discount.toFixed(2)}</span>
                      </p>
                    </>
                  )}
                  <p className="flex justify-between gap-3">
                    <span>Service amount (at salon)</span>
                    <span>₹{Number(a.service_price || 0).toFixed(2)}</span>
                  </p>
                  {hasCoupon && feeDiscount > 0 ? (
                    <>
                      <p className="flex justify-between gap-3">
                        <span>Convenience fee</span>
                        <span className="line-through text-gray-400">₹{feeBefore.toFixed(2)}</span>
                      </p>
                      <p className="flex justify-between text-green-600">
                        <span>Fee discount</span>
                        <span>−₹{feeDiscount.toFixed(2)}</span>
                      </p>
                    </>
                  ) : (
                    <p className="flex justify-between gap-3">
                      <span>Convenience fee (online)</span>
                      <span>₹{Number(a.convenience_fee || 0).toFixed(2)}</span>
                    </p>
                  )}
                  <p className="flex justify-between font-semibold text-gray-800 border-t border-gray-200 pt-1">
                    <span>Total</span>
                    <span>₹{Number(a.total_amount || a.final_amount || 0).toFixed(2)}</span>
                  </p>
                </div>
              );
            })()}
            <p className="flex items-center gap-2">
              <strong>Status:</strong>
              {selectedAppointment?.status ? (
                <StatusBadge status={selectedAppointment.status} />
              ) : (
                'N/A'
              )}
            </p>
            {selectedAppointment?.notes && (
              <p>
                <strong>Notes:</strong> {selectedAppointment.notes}
              </p>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
