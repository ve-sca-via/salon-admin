import { useState } from 'react';
import { 
  useGetCareerApplicationsQuery, 
  useUpdateCareerApplicationMutation,
  useLazyGetDocumentDownloadUrlQuery 
} from '../services/api/careerApi';
import { Card, StatStrip } from '../components/common/Card';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { FileText, RefreshCw } from 'lucide-react';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { StatusBadge } from '../components/common/Badge';
import { DetailList, DetailSection, EmailLink, PhoneLink } from '../components/common/DetailList';
import { Input, Select, Textarea } from '../components/common/FormElements';
import { SearchInput } from '../components/common/SearchInput';
import { toast } from 'react-toastify';
import { Table } from '../components/common/Table';
import { PageHeader } from '../components/common/PageHeader';
import { usePagination } from '../hooks/usePagination';
import { useStatusCounts } from '../hooks/useStatusCounts';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { openInNewTab } from '../utils/openInNewTab';
import { buildTablePagination } from '../utils/pagination';

const STATUS_OPTIONS = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview_scheduled', label: 'Interview Scheduled' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'hired', label: 'Hired' }
];

const DOCUMENTS = [
  { type: 'resume', label: 'Resume', field: 'resume_url' },
  { type: 'aadhaar_card', label: 'Aadhaar', field: 'aadhaar_url' },
  { type: 'photo', label: 'Photo', field: 'photo_url' },
];

export const CareerApplications = () => {
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, skip, pageSize } = usePagination(statusFilter, search);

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

  const handleOpenDocument = async (documentType) => {
    try {
      await openInNewTab(async () => {
        const result = await getDocumentUrl({ applicationId: selectedApplication.id, documentType }).unwrap();
        return result.download_url;
      }, "Couldn't open the document. Please try again.");
    } catch (error) {
      toast.error(error.message);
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
      cell: (application) => <StatusBadge status={application.status} />,
    },
    {
      header: 'Applied On',
      cell: (application) => formatDateTime(application.created_at),
    },
    {
      header: 'Actions',
      mobile: 'corner',
      cell: (application) => (
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${application.full_name}`} />}>
          <DropdownItem icon={RefreshCw} label="Update status" onClick={() => handleUpdateStatus(application)} />
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader title="Career Applications" subtitle="Manage job applications for RM positions" />

      {/* Search and filter share one line, also on a phone */}
      <div className="flex gap-2 lg:gap-4">
        <SearchInput label="Search applications" placeholder="Search name, email, phone or number" value={search} onChange={setSearch} className="flex-1 lg:max-w-xl" />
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
          onRowClick={handleViewDetails}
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
          onOpenDocument={handleOpenDocument}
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

const DocumentButtons = ({ application, onOpen }) => {
  const [openingType, setOpeningType] = useState(null);

  const handleOpen = async (type) => {
    setOpeningType(type);
    await onOpen(type);
    setOpeningType(null);
  };

  return (
    <div className="flex flex-wrap gap-2">
      {DOCUMENTS.map(({ type, label, field }) =>
        application[field] ? (
          <Button key={type} variant="outline" disabled={openingType !== null} onClick={() => handleOpen(type)}>
            <FileText className="mr-2 h-4 w-4" aria-hidden />
            {openingType === type ? 'Opening…' : label}
          </Button>
        ) : (
          <span key={type} className="inline-flex min-h-11 items-center rounded-lg bg-gray-100 px-4 text-sm text-gray-600">
            {label}: not uploaded
          </span>
        )
      )}
    </div>
  );
};

const ApplicationDetailsModal = ({ application, onClose, onOpenDocument, onUpdateStatus }) => (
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
      <DetailSection title="Application">
        <DetailList
          rows={[
            ['Number', application.application_number || application.id],
            ['Status', <StatusBadge key="status" status={application.status} />],
            ['Applied on', formatDateTime(application.created_at)],
            application.interview_scheduled_at && ['Interview', formatDateTime(application.interview_scheduled_at)],
            application.interview_location && ['Interview location', application.interview_location, { wide: true }],
          ]}
        />
      </DetailSection>

      <DetailSection title="Personal details">
        <DetailList
          rows={[
            ['Full name', application.full_name],
            ['Phone', application.phone && <PhoneLink phone={application.phone} />],
            ['Email', application.email && <EmailLink email={application.email} />, { wide: true }],
            ['Age', application.age],
            ['Qualification', application.highest_qualification],
            application.permanent_address && ['Permanent address', application.permanent_address, { wide: true }],
            application.current_address && ['Current address', application.current_address, { wide: true }],
          ]}
        />
      </DetailSection>

      {application.cover_letter && (
        <DetailSection title="Cover letter">
          <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-4 text-sm text-gray-800 wrap-anywhere">
            {application.cover_letter}
          </p>
        </DetailSection>
      )}

      <DetailSection title="Documents">
        <DocumentButtons application={application} onOpen={onOpenDocument} />
      </DetailSection>

      {(application.admin_notes || application.rejection_reason) && (
        <DetailSection title="Admin review">
          <DetailList
            rows={[
              application.admin_notes && ['Notes', application.admin_notes, { wide: true }],
              application.rejection_reason && ['Rejection reason', application.rejection_reason, { wide: true }],
            ]}
          />
        </DetailSection>
      )}
    </div>
  </Modal>
);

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
    <Modal
      isOpen={true}
      onClose={onClose}
      title="Update Application Status"
      size="md"
      isDirty={hasChanges(formData, initial)}
      isBusy={isLoading}
      footer={
        <div className="form-actions">
          <ModalCloseButton />
          <Button type="submit" form="application-status-form" disabled={isLoading}>
            {isLoading ? 'Updating...' : 'Update Status'}
          </Button>
        </div>
      }
    >
      <form id="application-status-form" onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-700 wrap-anywhere">
          <strong>{application.full_name}</strong> · {application.email}
        </p>
        <Select
          label="New status"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          options={STATUS_OPTIONS}
          required
        />
        {formData.status === 'rejected' && (
          <Textarea
            label="Rejection reason *"
            value={formData.rejection_reason}
            onChange={(e) => setFormData({ ...formData, rejection_reason: e.target.value })}
            placeholder="Reason for rejection"
            required
          />
        )}
        {formData.status === 'interview_scheduled' && (
          <>
            <Input
              label="Interview date and time"
              type="datetime-local"
              value={formData.interview_scheduled_at}
              onChange={(e) => setFormData({ ...formData, interview_scheduled_at: e.target.value })}
            />
            <Input
              label="Interview location"
              value={formData.interview_location}
              onChange={(e) => setFormData({ ...formData, interview_location: e.target.value })}
              placeholder="Office address or video call link"
            />
          </>
        )}
        <Textarea
          label="Admin notes"
          value={formData.admin_notes}
          onChange={(e) => setFormData({ ...formData, admin_notes: e.target.value })}
          placeholder="Add notes about this application"
        />
      </form>
    </Modal>
  );
};

export default CareerApplications;
