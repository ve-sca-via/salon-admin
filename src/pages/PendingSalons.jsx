import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { StatusBadge } from '../components/common/Badge';
import { ImageViewer } from '../components/common/ImageViewer';
import { toast } from 'react-toastify';
import { format } from 'date-fns';
import { 
  useGetPendingSalonsQuery,
  useApproveVendorRequestMutation,
  useRejectVendorRequestMutation,
} from '../services/api/salonApi';
import { usePagination } from '../hooks/usePagination';
import { buildEstimatedPagination } from '../utils/pagination';

import { AgreementButton } from '../components/salons/AgreementButton';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatINR } from '../utils/format';
import { listState } from '../utils/listState';
import { useConfirm } from '../hooks/useConfirm';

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
              <span className="px-2 py-0.5 text-[10px] bg-blue-100 text-blue-700 rounded-full font-bold uppercase tracking-wider">
                Regular Buyer
              </span>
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
              📍 Map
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
            <div className="text-xs text-gray-500">🕒 {row.opening_time} - {row.closing_time}</div>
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
          <div className="font-medium text-gray-900">{row.rm_profile?.profiles?.full_name || 'Unknown'}</div>
          <div className="text-sm text-gray-500">{row.rm_profile?.profiles?.email || 'N/A'}</div>
          <div className="text-xs text-blue-600 mt-1">Score: {row.rm_profile?.total_score || 0}</div>
        </div>
      ),
    },
    {
      header: 'Submitted On',
      accessorKey: 'submitted_at',
      cell: (row) => row.submitted_at ? format(new Date(row.submitted_at), 'MMM dd, yyyy HH:mm') : (row.created_at ? format(new Date(row.created_at), 'MMM dd, yyyy') : 'N/A'),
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
            {/* Basic Information */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Basic Information</h3>
              <div className="info-grid bg-gray-50 p-3 sm:p-4 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Business Name</p>
                  <p className="font-medium">{selectedRequest.business_name}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Business Type</p>
                  <p className="font-medium capitalize">{selectedRequest.business_type?.replace(/_/g, ' ')}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Request Type</p>
                  <p className="font-medium capitalize">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      selectedRequest.request_type === 'regular_buyer' 
                        ? 'bg-blue-100 text-blue-700' 
                        : 'bg-purple-100 text-purple-700'
                    }`}>
                      {selectedRequest.request_type === 'regular_buyer' ? 'Regular Buyer' : 'Salon'}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Outlet Type</p>
                  <p className="font-medium capitalize">{selectedRequest.outlet || 'Not Specified'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">GST Registered?</p>
                  <p className="font-medium">{selectedRequest.is_gst ? 'Yes' : 'No'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Name</p>
                  <p className="font-medium">{selectedRequest.owner_name}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Email</p>
                  <p className="font-medium">
                    {selectedRequest.owner_email || 'No email — buyer will activate via phone'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Phone</p>
                  <p className="font-medium">{selectedRequest.owner_phone}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Location</p>
                  <p className="font-medium">{selectedRequest.city}, {selectedRequest.state} {selectedRequest.pincode}</p>
                </div>
                {selectedRequest.latitude && selectedRequest.longitude && (
                  <div className="col-span-2">
                    <p className="text-sm text-gray-600">Coordinates</p>
                    <p className="font-medium text-xs flex flex-wrap items-center gap-x-2">
                      <span>📍 {selectedRequest.latitude.toFixed(6)}, {selectedRequest.longitude.toFixed(6)}</span>
                      <a 
                        href={`https://www.google.com/maps?q=${selectedRequest.latitude},${selectedRequest.longitude}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 text-blue-600 hover:underline"
                      >
                        View on Map →
                      </a>
                    </p>
                  </div>
                )}
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Address</p>
                  <p className="font-medium">{selectedRequest.business_address}</p>
                </div>
              </div>
            </div>

            {/* Legal & Compliance */}
            {(selectedRequest.gst_number || selectedRequest.pan_number || selectedRequest.business_license || selectedRequest.registration_certificate) && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Legal & Compliance</h3>
                <div className="info-grid bg-green-50 p-3 sm:p-4 rounded-lg">
                  {selectedRequest.gst_number && (
                    <div>
                      <p className="text-sm text-gray-600">GST Number</p>
                      <p className="font-mono font-medium">{selectedRequest.gst_number}</p>
                    </div>
                  )}
                  {selectedRequest.pan_number && (
                    <div>
                      <p className="text-sm text-gray-600">PAN Number</p>
                      <p className="font-mono font-medium">{selectedRequest.pan_number}</p>
                    </div>
                  )}
                  {selectedRequest.business_license && (
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Business License</p>
                      <a 
                        href={selectedRequest.business_license} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:underline text-sm flex items-center gap-1"
                      >
                        📄 View Document →
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Agreement Document - Highlighted Section */}
            {selectedRequest.registration_certificate && (
              <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-3 sm:p-6 rounded-xl border-2 border-indigo-300 shadow-md">
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <span className="bg-indigo-600 text-white w-8 h-8 rounded-full flex items-center justify-center text-lg">📄</span>
                  Agreement Document
                </h3>
                <div className="bg-white p-3 sm:p-5 rounded-lg shadow-sm border border-indigo-200">
                  <div className="flex items-center justify-between flex-wrap gap-3 sm:gap-4">
                    <div className="flex items-center gap-3 sm:gap-4">
                      <div className="bg-indigo-100 p-3 rounded-xl max-sm:hidden">
                        <svg className="w-8 h-8 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                      </div>
                      <div>
                        <p className="font-semibold text-gray-900 text-base">Salon Agreement Document</p>
                        <p className="text-sm text-gray-600 mt-1">Review the uploaded agreement document before approval</p>
                      </div>
                    </div>
                    <AgreementButton document={selectedRequest.registration_certificate} />
                  </div>
                </div>
              </div>
            )}

            {/* Business Hours & Schedule */}
            {selectedRequest.documents?.business_hours && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">📅 Business Hours</h3>
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-3 sm:p-4 rounded-lg border border-blue-200">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
                    {Object.entries(selectedRequest.documents.business_hours)
                      .filter(([day, hours]) => hours && hours !== 'Closed')
                      .map(([day, hours]) => (
                        <div key={day} className="bg-white p-3 rounded-lg shadow-sm border border-blue-100">
                          <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{day}</p>
                          <p className="text-sm font-medium text-gray-900">{hours}</p>
                        </div>
                      ))}
                  </div>
                  {Object.values(selectedRequest.documents.business_hours || {}).some(h => h === 'Closed') && (
                    <div className="mt-3 pt-3 border-t border-blue-200">
                      <p className="text-xs text-gray-600">
                        <span className="font-semibold">Closed:</span> {' '}
                        {Object.entries(selectedRequest.documents.business_hours)
                          .filter(([day, hours]) => hours === 'Closed')
                          .map(([day]) => day)
                          .join(', ')}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Facilities */}
            {(() => {
              const facilities = selectedRequest.facilities || selectedRequest.documents?.facilities;
              if (!facilities) return null;
              
              const activeFacilities = Object.entries(facilities).filter(([_, isAvailable]) => isAvailable);
              
              if (activeFacilities.length === 0) return null;
              
              return (
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">🛠️ Facilities</h3>
                  <div className="bg-teal-50 p-3 sm:p-4 rounded-lg border border-teal-200">
                    <div className="flex flex-wrap gap-2 text-sm">
                      {activeFacilities.map(([key]) => {
                        const label = key.replace('facility_', '').split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
                        return (
                          <span key={key} className="bg-white text-teal-800 px-3 py-1 rounded-full border border-teal-300 shadow-sm font-medium">
                            ✓ {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Contact & Submission Status */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">📋 Additional Details</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Contact Information */}
                {(selectedRequest.documents?.email || selectedRequest.documents?.phone) && (
                  <div className="bg-gradient-to-br from-green-50 to-emerald-50 p-3 sm:p-4 rounded-lg border border-green-200">
                    <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                      <span>📞</span> Alternative Contact
                    </h4>
                    <div className="space-y-2">
                      {selectedRequest.documents?.email && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs text-gray-500 w-16 pt-0.5">Email:</span>
                          <a href={`mailto:${selectedRequest.documents.email}`} className="text-sm font-medium text-green-700 hover:underline break-all">
                            {selectedRequest.documents.email}
                          </a>
                        </div>
                      )}
                      {selectedRequest.documents?.phone && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs text-gray-500 w-16 pt-0.5">Phone:</span>
                          <a href={`tel:${selectedRequest.documents.phone}`} className="text-sm font-medium text-green-700 hover:underline">
                            {selectedRequest.documents.phone}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Other Documents/Fields */}
                {selectedRequest.documents && Object.entries(selectedRequest.documents)
                  .filter(([key, value]) => {
                    // Skip already displayed fields
                    const skipKeys = ['services', 'business_hours', 'email', 'phone', 'current_step', 'cover_image', 'logo', 'cover_photo', 'images', 'gallery', 'facilities', 'business_name', 'business_type', 'owner_name', 'owner_email', 'owner_phone', 'city', 'state', 'pincode', 'latitude', 'longitude', 'business_address', 'gst_number', 'pan_number', 'business_license', 'registration_certificate', 'services_offered', 'outlet', 'is_gst', 'agreement_document', 'quick_add_services'];
                    if (skipKeys.includes(key)) return false;
                    if (value === null || value === undefined) return false;
                    if (typeof value === 'string' && !value.trim()) return false;
                    return true;
                  }).length > 0 && (
                  <div className="md:col-span-2">
                    {Object.entries(selectedRequest.documents)
                      .filter(([key, value]) => {
                        const skipKeys = ['services', 'business_hours', 'email', 'phone', 'current_step', 'cover_image', 'logo', 'cover_photo', 'images', 'gallery', 'facilities', 'business_name', 'business_type', 'owner_name', 'owner_email', 'owner_phone', 'city', 'state', 'pincode', 'latitude', 'longitude', 'business_address', 'gst_number', 'pan_number', 'business_license', 'registration_certificate', 'services_offered', 'outlet', 'is_gst', 'agreement_document', 'quick_add_services'];
                        if (skipKeys.includes(key)) return false;
                        if (value === null || value === undefined) return false;
                        if (typeof value === 'string' && !value.trim()) return false;
                        return true;
                      })
                      .map(([key, value]) => (
                        <div key={key} className="bg-gradient-to-br from-gray-50 to-slate-50 p-3 sm:p-4 rounded-lg border border-gray-200">
                          <h4 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                            <span>📝</span> {key.replace(/_/g, ' ').split(' ').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                          </h4>
                          <div className="bg-white p-3 sm:p-4 rounded-lg border border-gray-200">
                            {typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://')) ? (
                              <a 
                                href={value} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-blue-600 hover:underline inline-flex items-center gap-1 text-sm font-medium"
                              >
                                🔗 View Document →
                              </a>
                            ) : typeof value === 'object' && value !== null ? (
                              <pre className="text-xs bg-gray-50 p-3 rounded overflow-x-auto max-h-48">
                                {JSON.stringify(value, null, 2)}
                              </pre>
                            ) : (
                              <p className="text-gray-700 leading-relaxed whitespace-pre-wrap">{String(value)}</p>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            {/* Photos Gallery */}
            {(() => {
              const allImages = [];
              
              if (selectedRequest.documents?.logo) {
                allImages.push({ url: selectedRequest.documents.logo, label: 'Logo', type: 'logo' });
              }
              // Use cover_image_url (primary) or fallback to documents.cover_image
              const coverImage = selectedRequest.cover_image_url || selectedRequest.documents?.cover_image;
              if (coverImage) {
                allImages.push({ url: coverImage, label: 'Cover', type: 'cover' });
              }
              if (selectedRequest.gallery_images && Array.isArray(selectedRequest.gallery_images)) {
                selectedRequest.gallery_images.forEach((img, idx) => {
                  allImages.push({ url: img, label: `Gallery ${idx + 1}`, type: 'gallery' });
                });
              }
              
              return allImages.length > 0 ? (
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">📸 Photos</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
                    {allImages.map((image, idx) => (
                      <ImageViewer key={idx} images={allImages.map(img => img.url)} initialIndex={idx}>
                        <div className="relative group rounded-lg cursor-pointer bg-gray-50 border-2 border-gray-200 hover:border-purple-400 transition-all overflow-hidden">
                          <div className="relative w-full bg-white" style={{ paddingBottom: '100%' }}>
                            <img 
                              src={image.url} 
                              alt={image.label} 
                              className={`absolute inset-0 w-full h-full transition-transform group-hover:scale-110 ${
                                image.type === 'logo' ? 'object-contain p-3' : 'object-cover'
                              }`}
                              loading="eager"
                            />
                          </div>
                          <div className="absolute inset-0 bg-transparent group-hover:bg-black/40 transition-all flex items-center justify-center pointer-events-none">
                            <div className="opacity-0 group-hover:opacity-100 transition-opacity">
                              <div className="bg-white rounded-full p-2 shadow-lg">
                                <svg className="w-5 h-5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7" />
                                </svg>
                              </div>
                            </div>
                          </div>
                          <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/50 to-transparent p-2 pointer-events-none">
                            <p className="text-white text-xs font-medium text-center drop-shadow-lg">{image.label}</p>
                          </div>
                        </div>
                      </ImageViewer>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}

            {/* Services Offered */}
            {selectedRequest.services_offered && Object.keys(selectedRequest.services_offered).length > 0 && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">
                  Services Offered
                </h3>
                <div className="bg-purple-50 p-2 sm:p-4 rounded-lg">
                  {typeof selectedRequest.services_offered === 'object' && (
                    <div className="space-y-3">
                      {Object.entries(selectedRequest.services_offered).map(([category, services]) => (
                        <div key={category} className="bg-white p-3 rounded-lg border border-purple-200">
                          <h4 className="font-semibold text-purple-900 mb-2 capitalize">{category.replace(/_/g, ' ')}</h4>
                          <div className="space-y-2">
                            {Array.isArray(services) && services.map((service, idx) => (
                              <div key={idx} className="flex justify-between items-center gap-3">
                                <div className="min-w-0 wrap-anywhere">
                                  <div className="flex flex-wrap items-center gap-x-2">
                                    <span className="font-medium text-gray-900">{typeof service === 'object' ? service.name : service}</span>
                                    {typeof service === 'object' && service.gender_category && service.gender_category !== 'both' && (
                                      <span className={`px-2 py-0.5 text-[10px] rounded-full uppercase tracking-wider font-semibold ${
                                        service.gender_category === 'male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                                      }`}>
                                        {service.gender_category}
                                      </span>
                                    )}
                                  </div>
                                  {typeof service === 'object' && service.description && (
                                    <p className="text-xs text-gray-600 mt-1">{service.description}</p>
                                  )}
                                </div>
                                {typeof service === 'object' && (
                                  <div className="shrink-0 text-right">
                                    {service.price && (
                                      <p className="font-semibold text-purple-600">₹{service.price}</p>
                                    )}
                                    {service.duration_minutes && (
                                      <p className="text-xs text-gray-500">{service.duration_minutes} min</p>
                                    )}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* RM Information */}
            <div className="bg-blue-50 p-3 sm:p-4 rounded-lg">
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Submitted By</h3>
              <div className="info-grid">
                <div>
                  <p className="text-sm text-gray-600">Relationship Manager</p>
                  <p className="font-medium text-gray-900">{selectedRequest.rm_profile?.profiles?.full_name || 'Unknown RM'}</p>
                  <p className="text-sm text-gray-600">{selectedRequest.rm_profile?.profiles?.email || 'N/A'}</p>
                  <p className="text-sm text-gray-600">{selectedRequest.rm_profile?.profiles?.phone || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">RM Performance</p>
                  <p className="text-lg font-semibold text-blue-600">{selectedRequest.rm_profile?.total_score || 0} points</p>
                  {selectedRequest.rm_profile?.territories && (
                    <p className="text-xs text-gray-500 mt-1">Territory: {selectedRequest.rm_profile.territories}</p>
                  )}
                </div>
                <div>
                  <p className="text-sm text-gray-600">Created On</p>
                  <p className="text-sm font-medium">
                    {selectedRequest.created_at ? format(new Date(selectedRequest.created_at), 'PPpp') : 'Unknown'}
                  </p>
                </div>
                {selectedRequest.submitted_at && (
                  <div>
                    <p className="text-sm text-gray-600">Submitted On</p>
                    <p className="text-sm font-medium">
                      {format(new Date(selectedRequest.submitted_at), 'PPpp')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Custom Registration Fee (Optional) */}
            <div>
              <label htmlFor="customFee" className="block text-sm font-medium text-gray-700 mb-2">
                Custom Registration Fee (Optional)
              </label>
              <input
                id="customFee"
                type="number"
                min="0"
                step="0.01"
                value={customFee}
                onChange={(e) => setCustomFee(e.target.value)}
                placeholder="Leave blank to use the default fee"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-gray-500 mt-1">
                Overrides the default {selectedRequest.request_type === 'regular_buyer' ? 'regular buyer' : 'vendor'} registration fee for this account only. Enter 0 to waive it. Editable later from Salons.
              </p>
            </div>

            {/* Admin Notes (Optional) */}
            <div>
              <label htmlFor="approvalNotes" className="block text-sm font-medium text-gray-700 mb-2">
                Approval Notes (Optional)
              </label>
              <textarea
                id="approvalNotes"
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                placeholder="Add any notes about this approval (optional)..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                rows={3}
              />
              <p className="text-xs text-gray-500 mt-1">
                If left empty, will default to "Approved by {user?.full_name || 'admin'}"
              </p>
            </div>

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
          <div>
            <label htmlFor="rejectionReason" className="block text-sm font-medium text-gray-700 mb-2">
              Rejection Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              id="rejectionReason"
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent min-h-[120px]"
              placeholder="Explain why this submission is being rejected..."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default PendingSalons;
