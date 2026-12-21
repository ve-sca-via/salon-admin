import { useState } from 'react';
import {
  useGetPartnerRequestsQuery,
  useUpdatePartnerRequestMutation,
} from '../services/api/partnerApi';
import { Card, StatStrip } from '../components/common/Card';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { RefreshCw } from 'lucide-react';
import { StatusBadge } from '../components/common/Badge';
import { DetailList, DetailSection, EmailLink, PhoneLink } from '../components/common/DetailList';
import { Select, Textarea } from '../components/common/FormElements';
import { SearchInput } from '../components/common/SearchInput';
import { toast } from 'react-toastify';
import { Table } from '../components/common/Table';
import { PageHeader } from '../components/common/PageHeader';
import { usePagination } from '../hooks/usePagination';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { useStatusCounts } from '../hooks/useStatusCounts';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { buildTablePagination } from '../utils/pagination';

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  // 'approved' is the stored value; it only records interest, so it is shown as
  // "Qualified" — it creates no salon or account (audit F-28).
  { value: 'approved', label: 'Qualified' },
  { value: 'rejected', label: 'Rejected' },
];

const FILTERS = { status: (value) => STATUS_OPTIONS.some((option) => option.value === value) };

const PartnerStatus = ({ status }) => (
  <StatusBadge status={status} label={STATUS_OPTIONS.find((option) => option.value === status)?.label} />
);

export const PartnerRequests = () => {
  const [{ status: statusFilter }, setFilters] = useUrlFilters(FILTERS);
  const setStatusFilter = (status) => setFilters({ status });
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, skip, pageSize } = usePagination(statusFilter, search);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const query = useGetPartnerRequestsQuery({
    status: statusFilter || undefined,
    search: search || undefined,
    skip,
    limit: pageSize,
  });
  const { data: listData, tableProps } = listState(query);

  const [updateRequest, { isLoading: isUpdating }] = useUpdatePartnerRequestMutation();

  const requests = listData?.requests || [];
  const tablePagination = buildTablePagination(
    currentPage,
    listData?.total ?? requests.length,
    pageSize
  );
  const hasFilters = Boolean(statusFilter || search);
  const clearFilters = () => {
    setStatusFilter('');
    setSearch('');
  };
  const counts = useStatusCounts(useGetPartnerRequestsQuery, ['new', 'contacted', 'approved'], search);

  const handleViewDetails = (request) => {
    setSelectedRequest(request);
    setShowDetailsModal(true);
  };

  const handleUpdateStatus = (request) => {
    setSelectedRequest(request);
    setShowUpdateModal(true);
  };

  const columns = [
    {
      header: 'Vendor',
      mobile: 'title',
      maxWidth: 'clamp(10rem, 18vw, 24rem)',
      title: (request) => [request.shop_name, request.owner_name, request.phone].filter(Boolean).join(', '),
      cell: (request) => (
        <div>
          <div className="font-medium text-gray-900">{request.shop_name}</div>
          <div className="text-sm text-gray-500">{request.owner_name}</div>
          <div className="text-sm text-gray-500">{request.phone}</div>
        </div>
      ),
    },
    {
      header: 'Status',
      mobile: 'corner',
      cell: (request) => <PartnerStatus status={request.status} />,
    },
    { header: 'Shop Type', maxWidth: '10rem', title: (request) => request.shop_type, cell: (request) => request.shop_type },
    {
      header: 'Location',
      mobile: 'wide',
      maxWidth: 'clamp(9rem, 14vw, 20rem)',
      title: (request) => request.location,
      cell: (request) => request.location,
    },
    { header: 'Received', cell: (request) => formatDateTime(request.created_at) },
    {
      header: 'Actions',
      mobile: 'inline',
      cell: (request) => (
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${request.shop_name}`} />}>
          <DropdownItem icon={RefreshCw} label="Update status" onClick={() => handleUpdateStatus(request)} />
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Partner Requests" subtitle="Vendors who want to partner with Lubist" />

      {/* Search and filter share one line, also on a phone */}
      <div className="flex gap-2 lg:gap-4">
        <SearchInput label="Search partner requests" placeholder="Search owner, shop, phone or location" value={search} onChange={setSearch} className="flex-1 lg:max-w-xl" />
        <div className="w-32 shrink-0 lg:w-56">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[{ value: '', label: 'All Statuses' }, ...STATUS_OPTIONS]}
          />
        </div>
      </div>

      <StatStrip
        isLoading={counts.isLoading}
        items={[
          { label: 'Total', value: counts.total },
          {
            label: 'New',
            value: counts.new,
            className: 'text-yellow-600',
          },
          {
            label: 'Contacted',
            value: counts.contacted,
            className: 'text-blue-600',
          },
          {
            label: 'Qualified',
            value: counts.approved,
            className: 'text-emerald-600',
          },
        ]}
      />

      <Card flush>
        <Table
          columns={columns}
          onRowClick={handleViewDetails}
          data={requests}
          {...tableProps}
          emptyText={hasFilters ? 'No requests match your filters' : 'No partner requests yet'}
          onClearFilters={hasFilters ? clearFilters : undefined}
          pagination={tablePagination}
          onPageChange={onPageChange}
        />
      </Card>

      {/* Details Modal */}
      {showDetailsModal && selectedRequest && (
        <RequestDetailsModal
          request={selectedRequest}
          onUpdateStatus={() => {
            setShowDetailsModal(false);
            setShowUpdateModal(true);
          }}
          onClose={() => {
            setShowDetailsModal(false);
            setSelectedRequest(null);
          }}
        />
      )}
      {showUpdateModal && selectedRequest && (
        <UpdateStatusModal
          request={selectedRequest}
          onClose={() => {
            setShowUpdateModal(false);
            setSelectedRequest(null);
          }}
          onUpdate={async (data) => {
            try {
              await updateRequest({
                requestId: selectedRequest.id,
                ...data,
              }).unwrap();
              toast.success('Partner request updated successfully');
              setShowUpdateModal(false);
              setSelectedRequest(null);
            } catch (error) {
              toast.error(getApiErrorMessage(error, 'Failed to update partner request'));
            }
          }}
          isLoading={isUpdating}
        />
      )}
    </div>
  );
};

const RequestDetailsModal = ({ request, onClose, onUpdateStatus }) => (
  <Modal
    isOpen={true}
    onClose={onClose}
    title="Partner Request Details"
    size="lg"
    footer={
      <div className="form-actions">
        <ModalCloseButton>Close</ModalCloseButton>
        <Button onClick={onUpdateStatus}>Update status</Button>
      </div>
    }
  >
    <div className="space-y-5">
      <DetailSection title="Vendor details">
        <DetailList
          rows={[
            ['Shop name', request.shop_name],
            ['Status', <PartnerStatus key="status" status={request.status} />],
            ['Owner name', request.owner_name],
            ['Phone', request.phone && <PhoneLink phone={request.phone} />],
            ['Email', request.email && <EmailLink email={request.email} />, { wide: true }],
            ['Shop type', request.shop_type],
            ['Received on', formatDateTime(request.created_at)],
            ['Location', request.location, { wide: true }],
          ]}
        />
      </DetailSection>

      {request.admin_notes && (
        <DetailSection title="Admin notes">
          <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-4 text-sm text-gray-800 wrap-anywhere">
            {request.admin_notes}
          </p>
        </DetailSection>
      )}
    </div>
  </Modal>
);

// Update Status Modal Component
const UpdateStatusModal = ({ request, onClose, onUpdate, isLoading }) => {
  const [initial] = useState(() => ({
    status: request.status,
    admin_notes: request.admin_notes || '',
  }));
  const [formData, setFormData] = useState(initial);

  const handleSubmit = (e) => {
    e.preventDefault();
    const submitData = { ...formData };
    if (!submitData.admin_notes || submitData.admin_notes.trim() === '') {
      submitData.admin_notes = null;
    }
    onUpdate(submitData);
  };

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Update Partner Request"
      size="md"
      isDirty={hasChanges(formData, initial)}
      isBusy={isLoading}
      footer={
        <div className="form-actions">
          <ModalCloseButton />
          <Button type="submit" form="partner-status-form" disabled={isLoading}>
            {isLoading ? 'Updating...' : 'Update'}
          </Button>
        </div>
      }
    >
      <form id="partner-status-form" onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-700 wrap-anywhere">
          <strong>{request.shop_name}</strong> · {[request.owner_name, request.email].filter(Boolean).join(' · ')}
        </p>
        <Select
          label="Status"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          options={STATUS_OPTIONS}
          help="Status is for tracking only. To onboard the salon, an RM submits it for approval."
          required
        />
        <Textarea
          label="Admin notes"
          value={formData.admin_notes}
          onChange={(e) => setFormData({ ...formData, admin_notes: e.target.value })}
          placeholder="Add notes about this request"
        />
      </form>
    </Modal>
  );
};

export default PartnerRequests;
