import { useState, useEffect } from 'react';
import {
  useGetPartnerRequestsQuery,
  useUpdatePartnerRequestMutation,
} from '../services/api/partnerApi';
import { Card, StatStrip } from '../components/common/Card';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Search } from 'lucide-react';
import { toast } from 'react-toastify';
import { Table } from '../components/common/Table';
import { PageHeader } from '../components/common/PageHeader';
import { usePagination } from '../hooks/usePagination';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { useStatusCounts } from '../hooks/useStatusCounts';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { buildTablePagination } from '../utils/pagination';

const STATUS_COLORS = {
  new: 'bg-yellow-100 text-yellow-800',
  contacted: 'bg-blue-100 text-blue-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
};

const STATUS_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  // 'approved' is the stored value; it only records interest, so it is shown as
  // "Qualified" — it creates no salon or account (audit F-28).
  { value: 'approved', label: 'Qualified' },
  { value: 'rejected', label: 'Rejected' },
];

const FILTERS = { status: (value) => STATUS_OPTIONS.some((option) => option.value === value) };

const formatDate = (dateString) => {
  if (!dateString) return 'N/A';
  return new Date(dateString).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const PartnerRequests = () => {
  const [{ status: statusFilter }, setFilters] = useUrlFilters(FILTERS);
  const setStatusFilter = (status) => setFilters({ status });
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, skip, pageSize } = usePagination(statusFilter, search);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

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
    setSearchInput('');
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
      cell: (request) => (
        <span className={`px-2 py-1 inline-flex text-xs font-semibold rounded-full ${STATUS_COLORS[request.status]}`}>
          {STATUS_OPTIONS.find((s) => s.value === request.status)?.label || request.status}
        </span>
      ),
    },
    { header: 'Shop Type', maxWidth: '10rem', title: (request) => request.shop_type, cell: (request) => request.shop_type },
    {
      header: 'Location',
      mobile: 'wide',
      maxWidth: 'clamp(9rem, 14vw, 20rem)',
      title: (request) => request.location,
      cell: (request) => request.location,
    },
    { header: 'Received', cell: (request) => formatDate(request.created_at) },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (request) => (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleViewDetails(request)}>
            View
          </Button>
          <Button size="sm" onClick={() => handleUpdateStatus(request)}>
            Update
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Partner Requests" subtitle="Vendors who want to partner with Lubist" />

      {/* Search and filter share one line, also on a phone */}
      <div className="flex gap-2 lg:gap-4">
        <div className="relative min-w-0 flex-1 lg:max-w-xl">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400 pointer-events-none" aria-hidden />
          <input
            type="search"
            aria-label="Search partner requests"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search owner, shop, phone or location"
            className="w-full pl-10 pr-3 py-2.5 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-32 shrink-0 px-2 py-2 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent lg:w-56 lg:px-3"
        >
          <option value="">All Statuses</option>
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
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

// Request Details Modal Component
const RequestDetailsModal = ({ request, onClose, onUpdateStatus }) => {
  const InfoRow = ({ label, value }) => (
    <div>
      <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">{label}</label>
      <p className="text-gray-900 font-medium mt-1 wrap-anywhere">{value || 'N/A'}</p>
    </div>
  );

  return (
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
        <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-gray-200">
          <div>
            <p className="text-xs text-gray-600">Shop</p>
            <p className="text-base sm:text-lg font-bold text-gray-900 wrap-anywhere">{request.shop_name}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-600">Received on</p>
            <p className="text-sm font-medium text-gray-900">{formatDate(request.created_at)}</p>
          </div>
        </div>

        <div>
          <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Vendor Details</h4>
          <div className="info-grid bg-gray-50 p-3 rounded-lg">
            <InfoRow label="Owner Name" value={request.owner_name} />
            <InfoRow label="Shop Name" value={request.shop_name} />
            <InfoRow label="Shop Type" value={request.shop_type} />
            <InfoRow label="Phone" value={request.phone} />
            <div className="col-span-2">
              <InfoRow label="Email" value={request.email} />
            </div>
            <div className="col-span-2">
              <InfoRow label="Location" value={request.location} />
            </div>
          </div>
        </div>

        {request.admin_notes && (
          <div>
            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Admin Notes</h4>
            <div className="bg-blue-50 p-3 rounded-lg border-l-4 border-blue-400">
              <p className="text-sm text-blue-900 whitespace-pre-wrap">{request.admin_notes}</p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};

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
    <Modal isOpen={true} onClose={onClose} title="Update Partner Request" size="md" isDirty={hasChanges(formData, initial)} isBusy={isLoading}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 mb-4 wrap-anywhere">
          <p className="text-sm text-blue-900 font-medium">{request.shop_name}</p>
          <p className="text-xs text-blue-700">{request.owner_name} · {request.email}</p>
        </div>

        <div>
          <label className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-2">
            Status
          </label>
          <select
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-medium"
            required
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            Status is for tracking only. To onboard the salon, an RM submits it for approval.
          </p>
        </div>

        <div>
          <label className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-2">
            Admin Notes
          </label>
          <textarea
            value={formData.admin_notes}
            onChange={(e) => setFormData({ ...formData, admin_notes: e.target.value })}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            placeholder="Add notes about this request..."
          />
        </div>

        <div className="form-actions pt-4 border-t border-gray-200">
          <ModalCloseButton type="button" />
          <Button type="submit" disabled={isLoading}>
            {isLoading ? 'Updating...' : 'Update'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PartnerRequests;
