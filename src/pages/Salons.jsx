import { useState, useMemo } from 'react';
import { usePagination } from '../hooks/usePagination';
import { paginateClient, buildTablePagination } from '../utils/pagination';
import { 
  useGetSalonDirectoryQuery, 
  useUpdateSalonMutation,
  useToggleSalonStatusMutation,
  useSendPaymentReminderMutation,
  useResendApprovalEmailMutation
} from '../services/api/salonApi';
import { Table } from '../components/common/Table';
import { Modal } from '../components/common/Modal';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Dropdown, DropdownItem, DropdownDivider, DropdownTrigger } from '../components/common/Dropdown';
import { toast } from 'react-toastify';
import { AgreementButton } from '../components/salons/AgreementButton';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { listState } from '../utils/listState';
import { 
  CheckCircle, XCircle, AlertCircle, Star, 
  MapPin, Phone, Mail, User, Users, Eye, 
  Power, Shield, TrendingUp, Calendar, Search, Send
} from 'lucide-react';
import { displayEmail } from '../utils/displayEmail';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL || 'http://localhost:3000';

// Business buyers are never listed on the public site; everyone else is listed
// only while active, verified and paid.
const isBuyer = (salon) => salon.salon_type === 'regular_buyer';

const missingForListing = (salon) =>
  [
    !salon.is_active && 'activated',
    !salon.is_verified && 'verified',
    !salon.registration_fee_paid && 'paid for (registration fee)',
  ].filter(Boolean);

/** What a status change did, including what still keeps the salon hidden. */
const statusMessage = (salon, changes) => {
  const updated = { ...salon, ...changes };
  const verb = 'is_active' in changes
    ? (updated.is_active ? 'activated' : 'deactivated')
    : (updated.is_verified ? 'verified' : 'unverified');
  const done = `${salon.business_name} ${verb}`;
  const missing = missingForListing(updated);
  if (isBuyer(salon) || Object.values(changes)[0] === false) return done;
  if (missing.length === 0) return `${done}. It is now on the public site.`;
  return `${done}. It stays hidden from the public site until it is also ${missing.join(' and ')}.`;
};

const Salons = () => {
  // State
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const { currentPage, onPageChange, pageSize } = usePagination(activeTab, searchQuery);
  const [selectedSalon, setSelectedSalon] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [sendingReminder, setSendingReminder] = useState(null);
  const [resendingEmail, setResendingEmail] = useState(null);
  const [feeInput, setFeeInput] = useState('');
  const [savingFee, setSavingFee] = useState(false);

  const confirm = useConfirm();
  const { data: salonsData, tableProps } = listState(useGetSalonDirectoryQuery());
  const [updateSalon, { isLoading: isUpdatingSalon }] = useUpdateSalonMutation();
  const [toggleStatus, { isLoading: isTogglingStatus }] = useToggleSalonStatusMutation();
  const isChangingStatus = isUpdatingSalon || isTogglingStatus;
  const [sendPaymentReminder] = useSendPaymentReminderMutation();
  const [resendApprovalEmail] = useResendApprovalEmailMutation();
  
  // Smart filtering based on business needs
  const filteredSalons = useMemo(() => {
    if (!salonsData?.data) return [];
    
    let salons = salonsData.data;

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      salons = salons.filter(salon => 
        salon.business_name?.toLowerCase().includes(query) ||
        salon.email?.toLowerCase().includes(query) ||
        salon.phone?.includes(query) ||
        salon.city?.toLowerCase().includes(query)
      );
    }

    // Tab-based filtering
    switch (activeTab) {
      case 'needs_verification':
        return salons.filter(s => !s.is_verified);
      case 'needs_payment':
        return salons.filter(s => !s.registration_fee_paid);
      case 'inactive':
        return salons.filter(s => !s.is_active);
      default:
        return salons;
    }
  }, [salonsData, activeTab, searchQuery]);

  const paginatedSalons = useMemo(
    () => paginateClient(filteredSalons, currentPage, pageSize),
    [filteredSalons, currentPage, pageSize]
  );
  const tablePagination = buildTablePagination(
    currentPage,
    filteredSalons.length,
    pageSize
  );

  // Dashboard statistics
  const stats = useMemo(() => {
    if (!salonsData?.data) return {
      total: 0,
      active: 0,
      verified: 0,
      paid: 0,
      needsVerification: 0,
      needsPayment: 0,
      avgRating: 0,
    };
    
    const salons = salonsData.data;
    
    // Calculate average rating safely
    const totalRating = salons.reduce((sum, s) => sum + (s.average_rating || 0), 0);
    const avgRating = salons.length > 0 ? totalRating / salons.length : 0;
    
    return {
      total: salons.length,
      active: salons.filter(s => s.is_active).length,
      verified: salons.filter(s => s.is_verified).length,
      paid: salons.filter(s => s.registration_fee_paid).length,
      needsVerification: salons.filter(s => !s.is_verified).length,
      needsPayment: salons.filter(s => !s.registration_fee_paid).length,
      avgRating: avgRating,
    };
  }, [salonsData]);

  // Taking a salon off the public site is confirmed first; putting it back is not.
  const confirmHiding = (salon, action) =>
    confirm({
      title: `${action} ${salon.business_name}?`,
      message: isBuyer(salon)
        ? `${salon.business_name} is a business buyer and is not listed on the public site. You can reverse this at any time.`
        : `${salon.business_name} will be hidden from the public site and customers will not be able to book it. You can reverse this at any time.`,
      confirmLabel: `${action} ${isBuyer(salon) ? 'buyer' : 'salon'}`,
      tone: 'danger',
    });

  // Both resolve to true when the change was saved.
  const handleToggleVerification = async (salon) => {
    if (salon.is_verified && !(await confirmHiding(salon, 'Unverify'))) return false;
    const changes = { is_verified: !salon.is_verified };
    try {
      await updateSalon({ salonId: salon.id, data: changes }).unwrap();
      toast.success(statusMessage(salon, changes));
      return true;
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update verification status'));
      return false;
    }
  };

  const handleToggleActive = async (salon) => {
    if (salon.is_active && !(await confirmHiding(salon, 'Deactivate'))) return false;
    const changes = { is_active: !salon.is_active };
    try {
      await toggleStatus({ salonId: salon.id, isActive: changes.is_active }).unwrap();
      toast.success(statusMessage(salon, changes));
      return true;
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update salon status'));
      return false;
    }
  };

  const handleSendPaymentReminder = async (salon) => {
    setSendingReminder(salon.id);
    try {
      await sendPaymentReminder(salon.id).unwrap();
      toast.success(`Payment reminder sent to ${salon.email}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to send payment reminder'));
    } finally {
      setSendingReminder(null);
    }
  };

  const handleResendApprovalEmail = async (salon) => {
    setResendingEmail(salon.id);
    try {
      await resendApprovalEmail({ requestId: salon.join_request_id }).unwrap();
      toast.success(`Registration link sent to ${salon.email}`);
    } catch (error) {
      // This call is synchronous on the backend, so the message carries the
      // actual SMTP failure instead of a generic "something went wrong".
      toast.error(getApiErrorMessage(error, 'Failed to send approval email'));
    } finally {
      setResendingEmail(null);
    }
  };

  const openDetailModal = (salon) => {
    setSelectedSalon(salon);
    setFeeInput(
      salon.custom_registration_fee_amount === null || salon.custom_registration_fee_amount === undefined
        ? ''
        : String(salon.custom_registration_fee_amount)
    );
    setIsDetailModalOpen(true);
  };

  const handleSaveCustomFee = async () => {
    setSavingFee(true);
    try {
      const value = feeInput === '' ? null : Number(feeInput);
      await updateSalon({
        salonId: selectedSalon.id,
        data: { custom_registration_fee_amount: value }
      }).unwrap();
      setSelectedSalon((prev) => prev && { ...prev, custom_registration_fee_amount: value });
      toast.success(
        value === null
          ? 'Custom fee cleared - this account now uses the default registration fee'
          : `Custom registration fee set to ₹${value}`
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update custom fee'));
    } finally {
      setSavingFee(false);
    }
  };

  // Table columns - BUSINESS-FOCUSED, NOT DEV-FOCUSED
  const columns = [
    {
      header: 'Salon',
      mobile: 'title',
      accessor: 'business_name',
      cell: (salon) => (
        <div className="flex flex-col">
          <span className="font-semibold text-gray-900">{salon.business_name}</span>
          <span className="text-sm text-gray-500 flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {salon.city}, {salon.state}
          </span>
        </div>
      )
    },
    {
      header: 'Type',
      accessor: 'salon_type',
      cell: (salon) => (
        <Badge 
          variant={salon.salon_type === 'regular_buyer' ? 'info' : 'default'}
          className="w-fit"
        >
          {salon.salon_type === 'regular_buyer' ? 'Regular Buyer' : 'Salon'}
        </Badge>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      cell: (salon) => (
        <div className="flex flex-col gap-1">
          <Badge 
            variant={salon.is_active ? 'success' : 'default'}
            className="w-fit"
          >
            {salon.is_active ? '● Active' : '○ Inactive'}
          </Badge>
          <Badge 
            variant={salon.is_verified ? 'success' : 'warning'}
            className="w-fit"
          >
            {salon.is_verified ? (
              <span className="flex items-center gap-1">
                <Shield className="w-3 h-3" /> Verified
              </span>
            ) : (
              <span className="flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> Not Verified
              </span>
            )}
          </Badge>
        </div>
      )
    },
    {
      header: 'Payment',
      accessor: 'registration_fee_paid',
      cell: (salon) => (
        <Badge 
          variant={salon.registration_fee_paid ? 'success' : 'danger'}
          className="w-fit"
        >
          {salon.registration_fee_paid ? (
            <span className="flex items-center gap-1">
              <CheckCircle className="w-3 h-3" /> Paid
            </span>
          ) : (
            <span className="flex items-center gap-1">
              <XCircle className="w-3 h-3" /> Unpaid
            </span>
          )}
        </Badge>
      )
    },
    {
      header: 'Performance',
      accessor: 'performance',
      cell: (salon) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-1">
            <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />
            <span className="font-medium">{salon.average_rating?.toFixed(1) || 'N/A'}</span>
            <span className="text-xs text-gray-500">({salon.total_reviews || 0} reviews)</span>
          </div>
          {salon.average_rating >= 4.5 && (
            <Badge variant="success" className="text-xs w-fit mt-1">
              <TrendingUp className="w-3 h-3" /> Top Rated
            </Badge>
          )}
        </div>
      )
    },
    {
      header: 'Contact',
      mobile: 'wide',
      accessor: 'contact',
      cell: (salon) => (
        <div className="flex flex-col gap-1 text-sm max-lg:flex-row max-lg:flex-wrap max-lg:gap-x-4">
          <div className="flex items-center gap-1 text-gray-600">
            <Phone className="w-3 h-3" />
            <span>{salon.phone || 'N/A'}</span>
          </div>
          <div className="flex items-center gap-1 text-gray-600 min-w-0 lg:max-w-[200px]">
            <Mail className="w-3 h-3 shrink-0" />
            <span className="lg:truncate" title={salon.email}>{displayEmail(salon.email)}</span>
          </div>
        </div>
      )
    },
    {
      header: 'Registered',
      mobile: 'hidden',
      accessor: 'created_at',
      cell: (salon) => (
        <div className="flex flex-col text-sm">
          <span className="text-gray-900">
            {new Date(salon.created_at).toLocaleDateString()}
          </span>
          {salon.approved_at && (
            <span className="text-xs text-gray-500">
              Approved: {new Date(salon.approved_at).toLocaleDateString()}
            </span>
          )}
        </div>
      )
    },
    {
      header: 'Actions',
      mobile: 'corner',
      accessor: 'actions',
      cell: (salon) => (
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${salon.business_name}`} />}>
          <DropdownItem
            icon={Eye}
            label="View Details"
            onClick={() => openDetailModal(salon)}
            variant="default"
          />
          
          <DropdownDivider />
          
          <DropdownItem
            icon={Shield}
            label={salon.is_verified ? 'Unverify Salon' : 'Verify Salon'}
            onClick={() => handleToggleVerification(salon)}
            variant={salon.is_verified ? 'warning' : 'success'}
            disabled={isChangingStatus}
          />
          
          <DropdownItem
            icon={Power}
            label={salon.is_active ? 'Deactivate Salon' : 'Activate Salon'}
            onClick={() => handleToggleActive(salon)}
            variant={salon.is_active ? 'error' : 'success'}
            disabled={isChangingStatus}
          />
          
          {!salon.registration_fee_paid && (
            <>
              <DropdownDivider />
              <DropdownItem
                icon={Send}
                label={sendingReminder === salon.id ? "Sending..." : "Send Payment Reminder"}
                onClick={() => handleSendPaymentReminder(salon)}
                variant="warning"
                disabled={sendingReminder === salon.id}
              />
            </>
          )}

          {/* The vendor still has no account, so they never used (or never got)
              the registration link that approval emails them. */}
          {!salon.vendor_id && salon.join_request_id && (
            <DropdownItem
              icon={Mail}
              label={resendingEmail === salon.id ? "Sending..." : "Resend Approval Email"}
              onClick={() => handleResendApprovalEmail(salon)}
              variant="warning"
              disabled={resendingEmail === salon.id}
            />
          )}
        </Dropdown>
      )
    }
  ];

  const isFiltered = Boolean(searchQuery) || activeTab !== 'all';
  const clearFilters = () => {
    setSearchQuery('');
    setActiveTab('all');
  };

  const tabs = [
    { id: 'all', label: 'All Salons', count: stats.total },
    { id: 'needs_verification', label: 'Needs Verification', count: stats.needsVerification },
    { id: 'needs_payment', label: 'Needs Payment', count: stats.needsPayment },
    { id: 'inactive', label: 'Inactive', count: stats.total - stats.active },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      {/* Header */}
      <PageHeader title="Salon Management" subtitle="Monitor and manage all salons in the network" />

      {/* Tabs & Search */}
      <Card className="lg:p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:gap-4 items-start lg:items-center justify-between">
          {/* Tabs */}
          <div className="chip-row w-full lg:w-auto" data-scroll-x>
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 lg:px-4 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${
                    activeTab === tab.id ? 'bg-indigo-700' : 'bg-gray-200'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search salons..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>
        </div>
      </Card>

      {/* Salons Table */}
      <Card flush className="lg:overflow-hidden">
        <Table
          {...tableProps}
          data={paginatedSalons}
          columns={columns}
          pagination={tablePagination}
          onPageChange={onPageChange}
          emptyText={isFiltered ? 'No salons match your search' : 'No salons yet'}
          onClearFilters={isFiltered ? clearFilters : undefined}
        />
      </Card>

      {/* Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="Salon Details"
        size="xl"
        initialFocus="dialog"
        isBusy={isChangingStatus}
      >
        {selectedSalon && (
          <div className="space-y-4 lg:space-y-6">
            {/* Basic Information */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Basic Information</h3>
              <div className="info-grid bg-gray-50 p-3 sm:p-4 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Business Name</p>
                  <p className="font-medium">{selectedSalon.business_name}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Business Type</p>
                  <p className="font-medium capitalize">{selectedSalon.business_type?.replace(/_/g, ' ') || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Name</p>
                  <p className="font-medium">{selectedSalon.owner_name || selectedSalon.profiles?.full_name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Email</p>
                  <p className="font-medium">{selectedSalon.owner_email || selectedSalon.email}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Owner Phone</p>
                  <p className="font-medium">{selectedSalon.owner_phone || selectedSalon.phone}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Location</p>
                  <p className="font-medium">{selectedSalon.city}, {selectedSalon.state} {selectedSalon.pincode}</p>
                </div>
                {selectedSalon.latitude && selectedSalon.longitude && (
                  <div className="col-span-2">
                    <p className="text-sm text-gray-600">Coordinates</p>
                    <p className="font-medium text-xs flex flex-wrap items-center gap-x-2">
                      <span>📍 {selectedSalon.latitude.toFixed(6)}, {selectedSalon.longitude.toFixed(6)}</span>
                      <a 
                        href={`https://www.google.com/maps?q=${selectedSalon.latitude},${selectedSalon.longitude}`}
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
                  <p className="font-medium">
                    {selectedSalon.address_line1 && `${selectedSalon.address_line1}, `}
                    {selectedSalon.address_line2 && `${selectedSalon.address_line2}, `}
                    {selectedSalon.business_address || `${selectedSalon.city}, ${selectedSalon.state} ${selectedSalon.pincode}`}
                  </p>
                </div>
              </div>
            </div>

            {/* Legal & Compliance */}
            {(selectedSalon.gst_number || selectedSalon.pan_number || selectedSalon.business_license) && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Legal & Compliance</h3>
                <div className="info-grid bg-green-50 p-3 sm:p-4 rounded-lg">
                  {selectedSalon.gst_number && (
                    <div>
                      <p className="text-sm text-gray-600">GST Number</p>
                      <p className="font-mono font-medium">{selectedSalon.gst_number}</p>
                    </div>
                  )}
                  {selectedSalon.pan_number && (
                    <div>
                      <p className="text-sm text-gray-600">PAN Number</p>
                      <p className="font-mono font-medium">{selectedSalon.pan_number}</p>
                    </div>
                  )}
                  {selectedSalon.business_license && (
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Business License</p>
                      <a 
                        href={selectedSalon.business_license} 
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
            
            {/* Documents & Links */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Documents & Links</h3>
              <div className={`grid ${selectedSalon.is_active && selectedSalon.is_verified && selectedSalon.registration_fee_paid ? 'grid-cols-2' : 'grid-cols-1'} gap-3 sm:gap-4 bg-gray-50 p-3 sm:p-4 rounded-lg`}>
                {selectedSalon.agreement_document_url && (
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Agreement Document</p>
                    <AgreementButton document={selectedSalon.agreement_document_url} />
                  </div>
                )}
                {/* Only show Visit Salon if all compliance requirements are met */}
                {selectedSalon.is_active && selectedSalon.is_verified && selectedSalon.registration_fee_paid && (
                  <div>
                    <p className="text-sm text-gray-600 mb-2">Public Salon Page</p>
                    <a
                      href={`${FRONTEND_URL}/salons/${selectedSalon.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 sm:px-5 py-2.5 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition-colors shadow-sm"
                    >
                      <Eye className="w-4 h-4" />
                      Visit Salon
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Business Hours & Schedule */}
            {selectedSalon.documents?.business_hours && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">📅 Business Hours</h3>
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-3 sm:p-4 rounded-lg border border-blue-200">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3">
                    {Object.entries(selectedSalon.documents.business_hours)
                      .filter(([day, hours]) => hours && hours !== 'Closed')
                      .map(([day, hours]) => (
                        <div key={day} className="bg-white p-2 sm:p-3 rounded-lg shadow-sm border border-blue-100">
                          <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{day}</p>
                          <p className="text-sm font-medium text-gray-900">{hours}</p>
                        </div>
                      ))}
                  </div>
                  {Object.values(selectedSalon.documents.business_hours || {}).some(h => h === 'Closed') && (
                    <div className="mt-3 pt-3 border-t border-blue-200">
                      <p className="text-xs text-gray-600">
                        <span className="font-semibold">Closed:</span> {' '}
                        {Object.entries(selectedSalon.documents.business_hours)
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
              const facilities = selectedSalon.facilities || selectedSalon.documents?.facilities;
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

            {/* Status Info */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Status & Compliance</h3>
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                <div className="flex min-w-0 items-center gap-2 p-2 sm:p-3 rounded-lg max-sm:flex-col max-sm:gap-1 max-sm:text-center" style={{backgroundColor: selectedSalon.is_active ? '#f0fdf4' : '#fef2f2'}}>
                  {selectedSalon.is_active ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-500" />
                  )}
                  <span className="text-sm font-medium">{selectedSalon.is_active ? 'Active' : 'Inactive'}</span>
                </div>
                <div className="flex min-w-0 items-center gap-2 p-2 sm:p-3 rounded-lg max-sm:flex-col max-sm:gap-1 max-sm:text-center" style={{backgroundColor: selectedSalon.is_verified ? '#f0fdf4' : '#fef9e7'}}>
                  {selectedSalon.is_verified ? (
                    <Shield className="w-5 h-5 text-green-500" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-yellow-500" />
                  )}
                  <span className="text-sm font-medium">{selectedSalon.is_verified ? 'Verified' : 'Not Verified'}</span>
                </div>
                <div className="flex min-w-0 items-center gap-2 p-2 sm:p-3 rounded-lg max-sm:flex-col max-sm:gap-1 max-sm:text-center" style={{backgroundColor: selectedSalon.registration_fee_paid ? '#f0fdf4' : '#fef2f2'}}>
                  {selectedSalon.registration_fee_paid ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-500" />
                  )}
                  <span className="text-sm font-medium">{selectedSalon.registration_fee_paid ? 'Payment Complete' : 'Payment Pending'}</span>
                </div>
              </div>

              <div className="mt-4">
                <label htmlFor="customFeeInput" className="block text-sm font-medium text-gray-700 mb-1">
                  Custom Registration Fee
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="customFeeInput"
                    type="number"
                    min="0"
                    step="0.01"
                    value={feeInput}
                    onChange={(e) => setFeeInput(e.target.value)}
                    placeholder={`Default (${selectedSalon.salon_type === 'regular_buyer' ? 'regular buyer' : 'vendor'} fee)`}
                    className="min-w-0 flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    disabled={selectedSalon.registration_fee_paid}
                  />
                  <Button
                    size="sm"
                    onClick={handleSaveCustomFee}
                    disabled={savingFee || selectedSalon.registration_fee_paid}
                  >
                    {savingFee ? 'Saving...' : 'Save'}
                  </Button>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {selectedSalon.registration_fee_paid
                    ? 'Fee already paid - can no longer be changed.'
                    : 'Leave blank to use the platform default. Enter 0 to waive the fee for this account.'}
                </p>
              </div>
            </div>

            {/* Performance */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Performance Metrics</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-gray-600 text-sm">Average Rating:</span>
                  <div className="flex items-center gap-1 mt-1">
                    <Star className="w-5 h-5 text-yellow-500 fill-yellow-500" />
                    <span className="text-xl font-bold">{selectedSalon.average_rating?.toFixed(1) || 'N/A'}</span>
                  </div>
                </div>
                <div>
                  <span className="text-gray-600 text-sm">Total Reviews:</span>
                  <p className="text-xl font-bold mt-1">{selectedSalon.total_reviews || 0}</p>
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Timeline</h3>
              <div className="space-y-2 text-sm">
                <div className="flex flex-wrap items-center gap-x-2">
                  <Calendar className="w-4 h-4 text-gray-400" />
                  <span className="text-gray-600">Created:</span>
                  <span className="font-medium">{new Date(selectedSalon.created_at).toLocaleString()}</span>
                </div>
                {selectedSalon.approved_at && (
                  <div className="flex flex-wrap items-center gap-x-2">
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-gray-600">Approved:</span>
                    <span className="font-medium">{new Date(selectedSalon.approved_at).toLocaleString()}</span>
                  </div>
                )}
                {selectedSalon.registration_paid_at && (
                  <div className="flex flex-wrap items-center gap-x-2">
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-gray-600">Payment Received:</span>
                    <span className="font-medium">{new Date(selectedSalon.registration_paid_at).toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Relationships - Who Submitted */}
            {(selectedSalon.profiles || selectedSalon.rm_profiles) && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Submission Details</h3>
                <div className="space-y-3 text-sm">
                  {selectedSalon.rm_profiles && (
                    <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
                      <div className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4 text-blue-600" />
                        <span className="font-semibold text-blue-900">Added by Relationship Manager</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-700">
                        <span className="text-gray-600">RM Name:</span>
                        <span className="font-medium">{selectedSalon.rm_profiles.profiles?.full_name || 'Unknown'}</span>
                      </div>
                      {selectedSalon.created_at && (
                        <div className="flex items-center gap-2 text-gray-700 mt-1">
                          <Calendar className="w-3 h-3 text-gray-500" />
                          <span className="text-xs text-gray-600">
                            Submitted on {new Date(selectedSalon.created_at).toLocaleDateString()} at {new Date(selectedSalon.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {selectedSalon.profiles && (
                    <div className="p-3 bg-purple-50 rounded-lg border border-purple-100">
                      <div className="flex items-center gap-2 mb-2">
                        <User className="w-4 h-4 text-purple-600" />
                        <span className="font-semibold text-purple-900">Vendor/Owner</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-700">
                        <span className="text-gray-600">Name:</span>
                        <span className="font-medium">{selectedSalon.profiles.full_name || 'Unknown'}</span>
                      </div>
                      {!selectedSalon.rm_profiles && selectedSalon.created_at && (
                        <div className="flex items-center gap-2 text-gray-700 mt-1">
                          <Calendar className="w-3 h-3 text-gray-500" />
                          <span className="text-xs text-gray-600">
                            Self-registered on {new Date(selectedSalon.created_at).toLocaleDateString()} at {new Date(selectedSalon.created_at).toLocaleTimeString()}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-2 sm:gap-3 pt-4 border-t max-sm:*:px-2">
              <Button
                variant={selectedSalon.is_verified ? 'outline' : 'primary'}
                onClick={async () => {
                  if (await handleToggleVerification(selectedSalon)) setIsDetailModalOpen(false);
                }}
                disabled={isChangingStatus}
                className="flex-1"
              >
                <Shield className="w-4 h-4 mr-2" />
                {selectedSalon.is_verified ? 'Unverify' : 'Verify'} Salon
              </Button>
              
              <Button
                variant={selectedSalon.is_active ? 'danger' : 'success'}
                onClick={async () => {
                  if (await handleToggleActive(selectedSalon)) setIsDetailModalOpen(false);
                }}
                disabled={isChangingStatus}
                className="flex-1"
              >
                <Power className="w-4 h-4 mr-2" />
                {selectedSalon.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

    </div>
  );
};

export default Salons;
