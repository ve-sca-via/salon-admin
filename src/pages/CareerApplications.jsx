import { useState, useEffect } from 'react';
import { 
  useGetCareerApplicationsQuery, 
  useUpdateCareerApplicationMutation,
  useLazyGetDocumentDownloadUrlQuery 
} from '../services/api/careerApi';
import { Card, StatStrip } from '../components/common/Card';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Search } from 'lucide-react';
import { toast } from 'react-toastify';
import { Table } from '../components/common/Table';
import { PageHeader } from '../components/common/PageHeader';
import { usePagination } from '../hooks/usePagination';
import { useStatusCounts } from '../hooks/useStatusCounts';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { buildTablePagination } from '../utils/pagination';

const STATUS_COLORS = {
  pending: 'bg-yellow-100 text-yellow-800',
  under_review: 'bg-blue-100 text-blue-800',
  shortlisted: 'bg-green-100 text-green-800',
  interview_scheduled: 'bg-purple-100 text-purple-800',
  rejected: 'bg-red-100 text-red-800',
  hired: 'bg-emerald-100 text-emerald-800'
};

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview_scheduled', label: 'Interview Scheduled' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'hired', label: 'Hired' }
];

const formatDate = (dateString) => {
  if (!dateString) return 'N/A';
  return new Date(dateString).toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const CareerApplications = () => {
  const [statusFilter, setStatusFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, skip, pageSize } = usePagination(statusFilter, search);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const query = useGetCareerApplicationsQuery({
    status: statusFilter || undefined,
    search: search || undefined,
    skip,
    limit: pageSize,
  });
  const { data: listData, tableProps } = listState(query);
  
  const [updateApplication, { isLoading: isUpdating }] = useUpdateCareerApplicationMutation();
  const [getDocumentUrl] = useLazyGetDocumentDownloadUrlQuery();

  const applications = listData?.applications || [];
  const tablePagination = buildTablePagination(
    currentPage,
    listData?.total ?? applications.length,
    pageSize
  );
  const hasFilters = Boolean(statusFilter || search);
  const clearFilters = () => {
    setStatusFilter('');
    setSearchInput('');
    setSearch('');
  };
  const counts = useStatusCounts(useGetCareerApplicationsQuery, ['pending', 'shortlisted', 'hired'], search);

  const handleViewDetails = (application) => {
    setSelectedApplication(application);
    setShowDetailsModal(true);
  };

  const handleUpdateStatus = (application) => {
    setSelectedApplication(application);
    setShowUpdateModal(true);
  };

  const handleDownloadDocument = async (documentType) => {
    try {
      const result = await getDocumentUrl({
        applicationId: selectedApplication.id,
        documentType
      }).unwrap();
      
      if (result.download_url) {
        window.open(result.download_url, '_blank');
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to download document'));
    }
  };

  const columns = [
    {
      header: 'Applicant',
      mobile: 'title',
      maxWidth: 'clamp(10rem, 22vw, 26rem)',
      title: (application) => [application.full_name, application.email, application.phone].filter(Boolean).join(', '),
      cell: (application) => (
        <div>
          <div className="font-medium text-gray-900">{application.full_name}</div>
          <div className="text-sm text-gray-500">{application.email}</div>
          <div className="text-sm text-gray-500">{application.phone}</div>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (application) => (
        <span className={`px-2 py-1 inline-flex text-xs font-semibold rounded-full ${STATUS_COLORS[application.status]}`}>
          {STATUS_OPTIONS.find((s) => s.value === application.status)?.label || application.status}
        </span>
      ),
    },
    {
      header: 'Applied On',
      cell: (application) => formatDate(application.created_at),
    },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (application) => (
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleViewDetails(application)}>
            View
          </Button>
          <Button size="sm" onClick={() => handleUpdateStatus(application)}>
            Update
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Career Applications" subtitle="Manage job applications for RM positions" />

      {/* Search and filter share one line, also on a phone */}
      <div className="flex gap-2 lg:gap-4">
        <div className="relative min-w-0 flex-1 lg:max-w-xl">
          <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400 pointer-events-none" aria-hidden />
          <input
            type="search"
            aria-label="Search applications"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, email, phone or number"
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
            label: 'Pending',
            value: counts.pending,
            className: 'text-yellow-600',
          },
          {
            label: 'Shortlisted',
            value: counts.shortlisted,
            className: 'text-green-600',
          },
          {
            label: 'Hired',
            value: counts.hired,
            className: 'text-emerald-600',
          },
        ]}
      />

      <Card flush>
        <Table
          columns={columns}
          data={applications}
          {...tableProps}
          emptyText={hasFilters ? 'No applications match your filters' : 'No applications yet'}
          onClearFilters={hasFilters ? clearFilters : undefined}
          pagination={tablePagination}
          onPageChange={onPageChange}
        />
      </Card>

      {/* Details Modal */}
      {showDetailsModal && selectedApplication && (
        <ApplicationDetailsModal
          application={selectedApplication}
          onUpdateStatus={() => {
            setShowDetailsModal(false);
            setShowUpdateModal(true);
          }}
          onClose={() => {
            setShowDetailsModal(false);
            setSelectedApplication(null);
          }}
          onDownload={handleDownloadDocument}
        />
      )}
      {showUpdateModal && selectedApplication && (
        <UpdateStatusModal
          application={selectedApplication}
          onClose={() => {
            setShowUpdateModal(false);
            setSelectedApplication(null);
          }}
          onUpdate={async (data) => {
            try {
              await updateApplication({
                applicationId: selectedApplication.id,
                ...data
              }).unwrap();
              toast.success('Application updated successfully');
              setShowUpdateModal(false);
              setSelectedApplication(null);
            } catch (error) {
              toast.error(getApiErrorMessage(error, 'Failed to update application'));
            }
          }}
          isLoading={isUpdating}
        />
      )}


    </div>
  );
};

// Application Details Modal Component
const ApplicationDetailsModal = ({ application, onClose, onDownload, onUpdateStatus }) => {
  const InfoRow = ({ label, value }) => (
    <div>
      <label className="text-xs font-semibold text-gray-600 uppercase tracking-wider">{label}</label>
      <p className="text-gray-900 font-medium mt-1 wrap-anywhere">{value}</p>
    </div>
  );

  return (
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Application Details"
      size="lg"
      footer={
        <div className="form-actions">
          <ModalCloseButton>Close</ModalCloseButton>
          <Button onClick={onUpdateStatus}>Update status</Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Application Header with Number and Status */}
        <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-gray-200">
          <div>
            <p className="text-xs text-gray-600">Application #</p>
            <p className="text-base sm:text-lg font-bold text-gray-900 wrap-anywhere font-mono">{application.application_number || application.id}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-600">Applied on</p>
            <p className="text-sm font-medium text-gray-900">{formatDate(application.created_at)}</p>
          </div>
        </div>

        {/* Personal Information */}
        <div>
          <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Personal Details</h4>
          <div className="info-grid bg-gray-50 p-3 rounded-lg">
            <InfoRow label="Full Name" value={application.full_name} />
            <InfoRow label="Phone" value={application.phone} />
            <div className="col-span-2">
              <InfoRow label="Email" value={application.email} />
            </div>
            <InfoRow label="Age" value={application.age || 'N/A'} />
            <InfoRow label="Qualification" value={application.highest_qualification || 'N/A'} />
          </div>
          <div className="mt-3 space-y-3">
            {application.permanent_address && (
              <InfoRow label="Permanent Address" value={application.permanent_address} />
            )}
            {application.current_address && (
              <InfoRow label="Current Address" value={application.current_address} />
            )}
          </div>
        </div>


        {/* Cover Letter */}
        {application.cover_letter && (
          <div>
            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Cover Letter</h4>
            <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
              <p className="text-sm text-gray-800 whitespace-pre-wrap">{application.cover_letter}</p>
            </div>
          </div>
        )}

        {/* Documents */}
        <div>
          <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Documents</h4>
          <div className="grid grid-cols-3 gap-2">
            {[
              { key: 'resume', label: 'Resume', required: true },
              { key: 'aadhaar_card', label: 'Aadhaar', dbKey: 'aadhaar_url' },
              { key: 'photo', label: 'Photo', required: true },
            ].map(doc => {
              // Some DB columns don't follow the `{key}_url` convention
              // e.g. aadhaar_card is stored as aadhaar_url in the DB
              const urlKey = doc.dbKey || `${doc.key}_url`;
              const hasDoc = application[urlKey];
              return (
                <button
                  key={doc.key}
                  onClick={() => hasDoc && onDownload(doc.key)}
                  disabled={!hasDoc}
                  className={`flex flex-col items-center justify-center px-3 py-3 rounded-lg text-center text-sm font-medium transition-colors ${
                    hasDoc
                      ? 'bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  }`}
                  title={hasDoc ? `Download ${doc.label}` : `${doc.label} not uploaded`}
                >
                  <svg className="w-4 h-4 mb-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {doc.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Review Information */}
        {(application.admin_notes || application.rejection_reason) && (
          <div>
            <h4 className="text-sm font-bold text-gray-900 uppercase tracking-wider mb-3">Admin Review</h4>
            {application.admin_notes && (
              <div className="mb-3 bg-blue-50 p-3 rounded-lg border-l-4 border-blue-400">
                <p className="text-xs font-semibold text-blue-800 mb-1">Notes</p>
                <p className="text-sm text-blue-900">{application.admin_notes}</p>
              </div>
            )}
            {application.rejection_reason && (
              <div className="bg-red-50 p-3 rounded-lg border-l-4 border-red-400">
                <p className="text-xs font-semibold text-red-800 mb-1">Rejection Reason</p>
                <p className="text-sm text-red-900">{application.rejection_reason}</p>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

// Update Status Modal Component
const UpdateStatusModal = ({ application, onClose, onUpdate, isLoading }) => {
  const formatDateTimeLocal = (isoString) => {
    if (!isoString) return '';
    const date = new Date(isoString);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  };

  const [initial] = useState(() => ({
    status: application.status,
    admin_notes: application.admin_notes || '',
    rejection_reason: application.rejection_reason || '',
    interview_location: application.interview_location || '',
    interview_scheduled_at: formatDateTimeLocal(application.interview_scheduled_at)
  }));
  const [formData, setFormData] = useState(initial);

  const handleSubmit = (e) => {
    e.preventDefault();
    
    const submitData = { ...formData };
    
    if (submitData.interview_scheduled_at && submitData.interview_scheduled_at.trim() !== '') {
      submitData.interview_scheduled_at = new Date(submitData.interview_scheduled_at).toISOString();
    } else {
      submitData.interview_scheduled_at = null;
    }
    
    if (!submitData.admin_notes || submitData.admin_notes.trim() === '') {
      submitData.admin_notes = null;
    }
    if (!submitData.rejection_reason || submitData.rejection_reason.trim() === '') {
      submitData.rejection_reason = null;
    }
    if (!submitData.interview_location || submitData.interview_location.trim() === '') {
      submitData.interview_location = null;
    }
    
    onUpdate(submitData);
  };

  return (
    <Modal isOpen={true} onClose={onClose} title="Update Application Status" size="md" isDirty={hasChanges(formData, initial)} isBusy={isLoading}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Applicant Info Header */}
        <div className="bg-blue-50 p-3 rounded-lg border border-blue-200 mb-4 wrap-anywhere">
          <p className="text-sm text-blue-900 font-medium">{application.full_name}</p>
          <p className="text-xs text-blue-700">{application.email}</p>
        </div>

        {/* Status Selection */}
        <div>
          <label className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-2">
            New Status
          </label>
          <select
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-medium"
            required
          >
            {STATUS_OPTIONS.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {/* Admin Notes */}
        <div>
          <label className="block text-sm font-bold text-gray-900 uppercase tracking-wider mb-2">
            Admin Notes
          </label>
          <textarea
            value={formData.admin_notes}
            onChange={(e) => setFormData({ ...formData, admin_notes: e.target.value })}
            rows={3}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
            placeholder="Add notes about this application..."
          />
        </div>

        {/* Rejection Reason - Only show when status is rejected */}
        {formData.status === 'rejected' && (
          <div className="bg-red-50 p-3 rounded-lg border border-red-200">
            <label className="block text-sm font-bold text-red-900 uppercase tracking-wider mb-2">
              Rejection Reason
            </label>
            <textarea
              value={formData.rejection_reason}
              onChange={(e) => setFormData({ ...formData, rejection_reason: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-red-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
              placeholder="Reason for rejection..."
              required
            />
          </div>
        )}

        {/* Interview Details - Only show when status is interview_scheduled */}
        {formData.status === 'interview_scheduled' && (
          <div className="bg-purple-50 p-3 rounded-lg border border-purple-200 space-y-3">
            <div>
              <label className="block text-sm font-bold text-purple-900 uppercase tracking-wider mb-2">
                Interview Date & Time
              </label>
              <input
                type="datetime-local"
                value={formData.interview_scheduled_at}
                onChange={(e) => setFormData({ ...formData, interview_scheduled_at: e.target.value })}
                className="w-full px-3 py-2 border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-purple-900 uppercase tracking-wider mb-2">
                Interview Location
              </label>
              <input
                type="text"
                value={formData.interview_location}
                onChange={(e) => setFormData({ ...formData, interview_location: e.target.value })}
                className="w-full px-3 py-2 border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                placeholder="Office address or video call link..."
              />
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="form-actions pt-4 border-t border-gray-200">
          <ModalCloseButton type="button" />
          <Button type="submit" disabled={isLoading}>
            {isLoading ? 'Updating...' : 'Update Status'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default CareerApplications;
