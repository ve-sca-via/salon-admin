import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { DetailList, DetailSection, EmailLink, PhoneLink } from '../components/common/DetailList';
import { Input, Textarea } from '../components/common/FormElements';
import { ImageViewer } from '../components/common/ImageViewer';
import { toast } from 'react-toastify';
import { 
  useGetPendingSalonsQuery,
  useApproveVendorRequestMutation,
  useRejectVendorRequestMutation,
} from '../services/api/salonApi';
import { usePagination } from '../hooks/usePagination';
import { buildEstimatedPagination } from '../utils/pagination';

import {
  SalonBasics,
  SalonDocuments,
  SalonFacilities,
  SalonHours,
  SubmittedFields,
} from '../components/salons/SalonDetails';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate, formatDateTime, formatINR } from '../utils/format';
import { listState } from '../utils/listState';
import { useConfirm } from '../hooks/useConfirm';

// Parts of a request's `documents` that have their own place in the review, or
// only matter to the RM app's form. Anything else is listed as submitted.
const KNOWN_DOCUMENT_KEYS = [
  'services', 'business_hours', 'email', 'phone', 'current_step', 'cover_image', 'logo', 'cover_photo', 'images',
  'gallery', 'facilities', 'business_name', 'business_type', 'owner_name', 'owner_email', 'owner_phone', 'city',
  'state', 'pincode', 'latitude', 'longitude', 'business_address', 'gst_number', 'pan_number', 'business_license',
  'registration_certificate', 'services_offered', 'outlet', 'is_gst', 'agreement_document', 'quick_add_services',
];

const photosOf = (request) => {
  const cover = request.cover_image_url || request.documents?.cover_image;
  return [
    request.documents?.logo && { url: request.documents.logo, label: 'Logo', isLogo: true },
    cover && { url: cover, label: 'Cover' },
    ...(Array.isArray(request.gallery_images) ? request.gallery_images : []).map((url, index) => ({
      url,
      label: `Gallery ${index + 1}`,
    })),
  ].filter(Boolean);
};

const RequestPhotos = ({ request }) => {
  const photos = photosOf(request);
  if (photos.length === 0) return null;
  const urls = photos.map((photo) => photo.url);
  return (
    <DetailSection title="Photos">
      <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-4">
        {photos.map((photo, index) => (
          <figure key={`${photo.label}-${photo.url}`} className="min-w-0">
            <ImageViewer images={urls} initialIndex={index} label={`Open photo: ${photo.label}`}>
              <img
                src={photo.url}
                alt=""
                className={`aspect-square w-full rounded-lg border border-gray-200 bg-white ${
                  photo.isLogo ? 'object-contain p-3' : 'object-cover'
                }`}
              />
            </ImageViewer>
            <figcaption className="mt-1 text-center text-xs text-gray-600">{photo.label}</figcaption>
          </figure>
        ))}
      </div>
    </DetailSection>
  );
};

const OfferedServices = ({ offered }) => {
  if (!offered || typeof offered !== 'object' || Object.keys(offered).length === 0) return null;
  return (
    <DetailSection title="Services offered">
      <div className="space-y-4 rounded-lg bg-gray-50 p-3 sm:p-4">
        {Object.entries(offered).map(([category, services]) => (
          <div key={category}>
            <h4 className="font-semibold capitalize text-gray-900">{category.replace(/_/g, ' ')}</h4>
            <ul className="mt-1 divide-y divide-gray-200">
              {Array.isArray(services) &&
                services.map((entry, index) => {
                  const service = typeof entry === 'object' && entry !== null ? entry : { name: entry };
                  const isForOneGender = service.gender_category && service.gender_category !== 'both';
                  return (
                    <li key={index} className="flex items-start justify-between gap-3 py-2">
                      <div className="min-w-0 wrap-anywhere">
                        <span className="text-gray-900">{service.name}</span>
                        {isForOneGender && (
                          <span className="text-sm text-gray-600"> · {service.gender_category} only</span>
                        )}
                        {service.description && <p className="text-xs text-gray-600">{service.description}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        {service.price && <p className="font-medium text-gray-900">{formatINR(service.price)}</p>}
                        {service.duration_minutes && (
                          <p className="text-xs text-gray-600">{service.duration_minutes} min</p>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
      </div>
    </DetailSection>
  );
};

export const PendingSalons = () => {
  const { currentPage, onPageChange, offset, pageSize } = usePagination();
  const confirm = useConfirm();

  // RTK Query hooks
  const { data: pendingData, tableProps } = listState(
    useGetPendingSalonsQuery({ limit: pageSize, offset })
  );
  const [approveRequest] = useApproveVendorRequestMutation();
  const [rejectRequest] = useRejectVendorRequestMutation();
  
  const pendingRequests = pendingData?.data || pendingData || [];
  const { isLoading, isRefreshing, error: listError } = tableProps;
  const isSettled = !isLoading && !isRefreshing && !listError;
  const isEmpty = isSettled && pendingRequests.length === 0;

  // Approving the last request of a later page leaves that page empty.
  useEffect(() => {
    if (isEmpty && currentPage > 1) onPageChange(currentPage - 1);
  }, [isEmpty, currentPage, onPageChange]);

  const tablePagination = buildEstimatedPagination(currentPage, pendingRequests, pageSize);
  
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [approvalNotes, setApprovalNotes] = useState('');
  const [customFee, setCustomFee] = useState('');
  const [processing, setProcessing] = useState(false);
  const { user } = useSelector((state) => state.auth);
  const isBuyerRequest = selectedRequest?.request_type === 'regular_buyer';
  const documents = selectedRequest?.documents || {};
  const rm = selectedRequest?.rm_profile;

  const confirmApproval = () => {
    const { business_name: name, owner_email: email } = selectedRequest;
    const standardFee = `the standard ${isBuyerRequest ? 'business buyer' : 'salon'} fee`;
    const fee = customFee === '' ? standardFee : Number(customFee) === 0 ? 'waived (₹0)' : `${formatINR(customFee)} (custom)`;
    return confirm({
      title: `Approve ${name}?`,
      message: isBuyerRequest
        ? `${name} becomes a business buyer. The account is active straight away and the owner logs in with their phone number.`
        : `${name} is approved and a registration link is emailed to the owner.`,
      details: [
        `Owner email: ${email || 'none given'}`,
        `Registration fee: ${fee}`,
      ],
      confirmLabel: isBuyerRequest ? 'Approve buyer' : 'Approve salon',
    });
  };

  const handleApprove = async () => {
    if (!(await confirmApproval())) return;
    try {
      setProcessing(true);
      
      const notes = approvalNotes.trim() || `Approved by ${user?.full_name || 'admin'}`;
      
      const result = await approveRequest({
        requestId: selectedRequest.id,
        adminNotes: notes,
        customRegistrationFeeAmount: customFee
      }).unwrap();

      // The backend approves even when a later step fails (account creation,
      // geocoding, RM points) and lists those failures as warnings. Show them
      // instead of the all-clear, so a buyer whose account was never created is
      // not reported as able to log in (audit F-26).
      const warnings = result?.data?.warnings || [];
      if (warnings.length > 0) {
        toast.warning(
          `${selectedRequest.business_name} was approved, but: ${warnings.join('; ')}`,
          { autoClose: false }
        );
        setIsReviewModalOpen(false);
        setApprovalNotes('');
        setCustomFee('');
        setSelectedRequest(null);
        return;
      }

      // A regular_buyer's account is created right here, synchronously - there's no
      // emailed link and no self-service activation step for that role anymore.
      // Everyone else still gets the emailed registration link, dispatched after the
      // response, so we can't claim it was delivered here. Salons > Resend Approval
      // Email retries it and reports the real SMTP error if it didn't arrive.
      const successMessage = isBuyerRequest
        ? `${selectedRequest.business_name} has been approved! The buyer's account is active - they can log in with their phone number.`
        : `${selectedRequest.business_name} has been approved! Registration email is on its way to the owner.`;
      toast.success(successMessage);
      setIsReviewModalOpen(false);
      setApprovalNotes('');
      setCustomFee('');
      setSelectedRequest(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to approve salon submission'));
    } finally {
      setProcessing(false);
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      toast.error('Please provide a rejection reason');
      return;
    }

    try {
      setProcessing(true);
      
      await rejectRequest({
        requestId: selectedRequest.id,
        adminNotes: rejectionReason
      }).unwrap();

      toast.success(`${selectedRequest.business_name} has been rejected`);
      setIsRejectModalOpen(false);
      setIsReviewModalOpen(false);
      setRejectionReason('');
      setSelectedRequest(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to reject salon submission'));
    } finally {
      setProcessing(false);
    }
  };

  const openReviewModal = (request) => {
    setSelectedRequest(request);
    // Start every review blank: a fee typed for one request and then cancelled
    // must never carry over and be applied to a different account.
    setCustomFee('');
    setApprovalNotes('');
    setRejectionReason('');
    setIsReviewModalOpen(true);
  };

  const columns = [
    {
      header: 'Salon Details',
      mobile: 'title',
      accessorKey: 'business_name',
      maxWidth: 'clamp(10rem, 16vw, 22rem)',
      title: (row) => [row.business_name, row.owner_name, row.owner_email].filter(Boolean).join(', '),
      cell: (row) => (
        <div>
          <div className="flex flex-wrap items-center gap-x-2">
            <div className="font-medium text-gray-900">{row.business_name}</div>
            {row.request_type === 'regular_buyer' && (
              <Badge variant="info" size="sm">Regular Buyer</Badge>
            )}
          </div>
          <div className="text-xs text-gray-500 capitalize">{row.business_type?.replace(/_/g, ' ')}</div>
          <div className="text-sm text-gray-600 mt-1">{row.owner_name}</div>
          <div className="text-xs text-gray-500">
            {row.owner_email || 'No email — activates via phone'}
          </div>
        </div>
      ),
    },
    {
      header: 'Location',
      accessorKey: 'city',
      cell: (row) => (
        <div className="text-sm">
          <div className="font-medium">{row.city}, {row.state}</div>
          <div className="text-gray-500">{row.pincode}</div>
          {row.latitude && row.longitude && (
            <a 
              href={`https://www.google.com/maps?q=${row.latitude},${row.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs text-blue-600 hover:underline max-lg:py-2"
            >
              View on map
            </a>
          )}
        </div>
      ),
    },
    {
      header: 'Business Info',
      mobile: 'hidden',
      accessorKey: 'gst_number',
      cell: (row) => (
        <div className="text-sm">
          {row.gst_number && <div className="text-xs text-green-600">✓ GST</div>}
          {row.pan_number && <div className="text-xs text-green-600">✓ PAN</div>}
          {row.opening_time && row.closing_time && (
            <div className="text-xs text-gray-500">Open {row.opening_time} - {row.closing_time}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Submitted By (RM)',
      accessorKey: 'rm_profile',
      maxWidth: 'clamp(8rem, 13vw, 18rem)',
      title: (row) => [row.rm_profile?.profiles?.full_name, row.rm_profile?.profiles?.email].filter(Boolean).join(', '),
      cell: (row) => (
        <div>
          {row.rm_id ? (
            <Link to={`/rm-management/${row.rm_id}`} className="block font-medium text-gray-900 hover:text-amber-700 hover:underline max-lg:min-h-8 lg:truncate">
              {row.rm_profile?.profiles?.full_name || 'Unknown'}
            </Link>
          ) : (
            <div className="font-medium text-gray-900">Unknown</div>
          )}
          <div className="text-sm text-gray-500">{row.rm_profile?.profiles?.email || 'N/A'}</div>
          <div className="text-xs text-blue-600 mt-1">Score: {row.rm_profile?.total_score || 0}</div>
        </div>
      ),
    },
    {
      header: 'Submitted On',
      accessorKey: 'submitted_at',
      cell: (row) => (row.submitted_at ? formatDateTime(row.submitted_at) : formatDate(row.created_at)),
    },
    {
      header: 'Actions',
      mobile: 'inline',
      accessorKey: 'id',
      cell: (row) => (
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => openReviewModal(row)}
          >
            Review
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Pending Salon Submissions"
        subtitle="Review and approve salon submissions from relationship managers"
      />

      <Card flush>
        {isEmpty && currentPage === 1 ? (
          <div className="text-center py-8 lg:py-12">
            <div className="text-gray-400 text-5xl mb-4">✓</div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">All caught up!</h3>
            <p className="text-gray-600">No pending salon submissions at the moment</p>
          </div>
        ) : (
          <Table
            columns={columns}
            data={pendingRequests}
            {...tableProps}
            isLoading={isLoading || isEmpty}
            pagination={tablePagination}
            onPageChange={onPageChange}
          />
        )}
      </Card>

      {/* Review Modal */}
      <Modal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        title="Review Salon Submission"
        size="xl"
        initialFocus="dialog"
        isDirty={customFee !== '' || approvalNotes.trim() !== ''}
        isBusy={processing}
        footer={
          <div className="form-actions">
            <ModalCloseButton className="max-sm:hidden" />
            <Button
              variant="outline"
              className="text-red-700!"
              onClick={() => setIsRejectModalOpen(true)}
              disabled={processing}
            >
              Reject
            </Button>
            <Button variant="primary" onClick={handleApprove} disabled={processing}>
              {processing ? 'Approving...' : isBuyerRequest ? 'Approve Buyer' : 'Approve Salon'}
            </Button>
          </div>
        }
      >
        {selectedRequest && (
          <div className="space-y-4 lg:space-y-6">
            <SalonBasics
              salon={selectedRequest}
              noEmailText="No email. The buyer will activate via phone."
              extraRows={[
                ['Request type', isBuyerRequest ? 'Regular Buyer' : 'Salon'],
                ['Outlet type', selectedRequest.outlet || 'Not specified'],
                ['GST registered?', selectedRequest.is_gst ? 'Yes' : 'No'],
              ]}
              contactRows={[
                documents.email && ['Alternative email', <EmailLink key="email" email={documents.email} />],
                documents.phone && ['Alternative phone', <PhoneLink key="phone" phone={documents.phone} />],
              ]}
            />
            <SalonDocuments salon={selectedRequest} agreement={selectedRequest.registration_certificate} />
            <SalonHours hours={documents.business_hours} />
            <SalonFacilities facilities={selectedRequest.facilities || documents.facilities} />
            <SubmittedFields fields={documents} knownKeys={KNOWN_DOCUMENT_KEYS} />
            <RequestPhotos request={selectedRequest} />
            <OfferedServices offered={selectedRequest.services_offered} />

            <DetailSection title="Submitted by">
              <DetailList
                rows={[
                  [
                    'Relationship manager',
                    selectedRequest.rm_id ? (
                      <Link key="rm" to={`/rm-management/${selectedRequest.rm_id}`} className="font-medium text-blue-700 hover:underline">
                        {rm?.profiles?.full_name || 'Unknown'}
                      </Link>
                    ) : 'Unknown',
                  ],
                  ['RM score', `${rm?.total_score || 0} points`],
                  ['RM email', rm?.profiles?.email && <EmailLink email={rm.profiles.email} />],
                  ['RM phone', rm?.profiles?.phone && <PhoneLink phone={rm.profiles.phone} />],
                  rm?.territories && ['Territory', rm.territories, { wide: true }],
                  ['Created', formatDateTime(selectedRequest.created_at)],
                  selectedRequest.submitted_at && ['Submitted', formatDateTime(selectedRequest.submitted_at)],
                ]}
              />
            </DetailSection>

            <Input
              label="Custom registration fee (₹, optional)"
              type="number"
              min="0"
              step="0.01"
              value={customFee}
              onChange={(e) => setCustomFee(e.target.value)}
              placeholder="Leave blank to use the default fee"
              help={`Overrides the default ${isBuyerRequest ? 'regular buyer' : 'vendor'} registration fee for this account only. Enter 0 to waive it. You can change it later from Salons.`}
            />
            <Textarea
              label="Approval notes (optional)"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              placeholder="Add any notes about this approval"
              help={`If left empty, this is saved as "Approved by ${user?.full_name || 'admin'}".`}
            />
          </div>
        )}
      </Modal>

      {/* Opens over the review, so going back finds the notes and fee as they were. */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => {
          setIsRejectModalOpen(false);
          setRejectionReason('');
        }}
        title={isBuyerRequest ? 'Reject Buyer Submission' : 'Reject Salon Submission'}
        isDirty={rejectionReason.trim() !== ''}
        isBusy={processing}
        footer={
          <div className="form-actions">
            <ModalCloseButton>Back</ModalCloseButton>
            <Button
              variant="danger"
              onClick={handleReject}
              disabled={processing || !rejectionReason.trim()}
            >
              {processing ? 'Rejecting...' : 'Confirm Rejection'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            Please provide a reason for rejecting <strong>{selectedRequest?.business_name}</strong>. 
            This will be shared with the relationship manager.
          </p>
          <Textarea
            label="Rejection reason *"
            rows={5}
            required
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            placeholder="Explain why this submission is being rejected"
          />
        </div>
      </Modal>
    </div>
  );
};

export default PendingSalons;
