import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGetAllAppointmentsQuery } from '../services/api/appointmentApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { DetailList, DetailSection, EmailLink, PhoneLink } from '../components/common/DetailList';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { StatusBadge } from '../components/common/Badge';
import { APPOINTMENT_STATUS } from '../config/constants';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { usePagination } from '../hooks/usePagination';
import { IST, formatDate, formatINR } from '../utils/format';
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

const customerOf = (row) => ({
  name: row.profiles?.full_name || row.customer_name,
  email: row.profiles?.email || row.customer_email,
  phone: row.profiles?.phone || row.customer_phone,
});

const cityOf = (row) => row.salons?.city || row.salon?.city || row.salon_city;

const BookedServices = ({ services }) => {
  if (!Array.isArray(services) || services.length === 0) return <p className="text-gray-600">No services recorded.</p>;
  return (
    <ul className="divide-y divide-gray-200 rounded-lg bg-gray-50 px-3 sm:px-4">
      {services.map((service, index) => (
        <li key={index} className="flex items-start justify-between gap-3 py-2.5">
          <div className="min-w-0 wrap-anywhere">
            <p className="font-medium text-gray-900">
              {service.service_name || service.name || 'Service'}
              {service.quantity > 1 && ` × ${service.quantity}`}
            </p>
            {service.duration_minutes && <p className="text-sm text-gray-600">{service.duration_minutes} min</p>}
          </div>
          {service.line_total != null && <span className="shrink-0 text-gray-900">{formatINR(service.line_total)}</span>}
        </li>
      ))}
    </ul>
  );
};

/** What the customer paid online, what is due at the salon, and any coupon savings. */
const PaymentBreakdown = ({ booking }) => {
  const discount = Number(booking.discount_amount || 0);
  const feeDiscount = Number(booking.convenience_fee_discount || 0);
  const hasCoupon = Boolean(booking.coupon_code) && discount + feeDiscount > 0;
  const servicePrice = Number(booking.service_price || 0);
  const fee = Number(booking.convenience_fee || 0);
  const lines = [
    hasCoupon && discount > 0 && ['Service total', formatINR(booking.subtotal_service_price ?? servicePrice + discount)],
    hasCoupon && discount > 0 && ['Service discount', formatINR(-discount)],
    ['Service amount (at salon)', formatINR(servicePrice)],
    hasCoupon && feeDiscount > 0 && ['Convenience fee before discount', formatINR(fee + feeDiscount)],
    hasCoupon && feeDiscount > 0 && ['Fee discount', formatINR(-feeDiscount)],
    ['Convenience fee (online)', formatINR(fee)],
  ].filter(Boolean);

  return (
    <dl className="space-y-1.5 rounded-lg bg-gray-50 p-3 sm:p-4">
      {hasCoupon && (
        <div className="flex justify-between gap-3 text-green-800">
          <dt className="min-w-0 wrap-anywhere">Coupon {booking.coupon_code}</dt>
          <dd className="shrink-0">Saved {formatINR(discount + feeDiscount)}</dd>
        </div>
      )}
      {lines.map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-3">
          <dt className="text-gray-600">{label}</dt>
          <dd className="shrink-0 text-gray-900">{amount}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t border-gray-200 pt-1.5 font-semibold text-gray-900">
        <dt>Total</dt>
        <dd>{formatINR(booking.total_amount || booking.final_amount || 0)}</dd>
      </div>
    </dl>
  );
};

const BookingDetails = ({ booking }) => {
  const customer = customerOf(booking);
  return (
    <div className="space-y-5">
      <DetailSection title="Booking">
        <DetailList
          rows={[
            booking.booking_number && ['Booking number', booking.booking_number],
            ['Status', booking.status && <StatusBadge status={booking.status} />],
            ['Date', formatDate(booking.booking_date)],
            ['Time', booking.time_slots?.join(', ')],
            ['Salon', [salonNameOf(booking), cityOf(booking)].filter(Boolean).join(', '), { wide: true }],
            booking.notes && ['Notes', booking.notes, { wide: true }],
            booking.cancellation_reason && ['Cancellation reason', booking.cancellation_reason, { wide: true }],
          ]}
        />
      </DetailSection>
      <DetailSection title="Customer">
        <DetailList
          rows={[
            ['Name', customer.name],
            ['Phone', customer.phone && <PhoneLink phone={customer.phone} />],
            ['Email', customer.email && <EmailLink email={customer.email} />, { wide: true }],
          ]}
        />
      </DetailSection>
      <DetailSection title="Services">
        <BookedServices services={booking.services} />
      </DetailSection>
      <DetailSection title="Payment">
        <PaymentBreakdown booking={booking} />
      </DetailSection>
    </div>
  );
};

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
      title: (row) => Object.values(customerOf(row)).filter(Boolean).join(', '),
      cell: (row) => {
        const { name, email, phone } = customerOf(row);
        return (
          <div>
            <div className="font-medium text-gray-900">{name || 'Unknown Customer'}</div>
            <div className="text-sm text-gray-500">{email || phone}</div>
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
            {row.salon_id ? (
              <Link to={`/salons/${row.salon_id}`} className="block font-medium text-gray-900 hover:text-violet-700 hover:underline max-lg:min-h-8 lg:truncate">
                {salonName}
              </Link>
            ) : (
              <div className="font-medium text-gray-900">{salonName}</div>
            )}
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
            {formatDate(row.booking_date)}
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

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Appointments" subtitle="View bookings across all salons" />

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
        {selectedAppointment && <BookingDetails booking={selectedAppointment} />}
      </Modal>
    </div>
  );
};
