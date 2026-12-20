import { useState, useMemo } from 'react';
import { useUrlFilters } from '../hooks/useUrlFilters';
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
import { Badge, StatusBadge } from '../components/common/Badge';
import { DetailList, DetailSection } from '../components/common/DetailList';
import { FilterChips } from '../components/common/FilterChips';
import { Input } from '../components/common/FormElements';
import { SearchInput } from '../components/common/SearchInput';
import { Dropdown, DropdownItem, DropdownDivider, DropdownTrigger } from '../components/common/Dropdown';
import { toast } from 'react-toastify';
import { SalonBasics, SalonDocuments, SalonFacilities, SalonHours } from '../components/salons/SalonDetails';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime, formatINR } from '../utils/format';
import { listState } from '../utils/listState';
import { ExternalLink, Mail, Power, Send, Shield } from 'lucide-react';
import { displayEmail } from '../utils/displayEmail';

const NAME_WIDTH = 'clamp(9rem, 16vw, 22rem)';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL || 'http://localhost:3000';

// Business buyers are never listed on the public site; everyone else is listed
// only while active, verified and paid.
const isBuyer = (salon) => salon.salon_type === 'regular_buyer';

const ownerName = (salon) => salon.owner_name || salon.profiles?.full_name;

const missingForListing = (salon) =>
  [
    !salon.is_active && 'activated',
    !salon.is_verified && 'verified',
    !salon.registration_fee_paid && 'paid for (registration fee)',
  ].filter(Boolean);

const isListed = (salon) => !isBuyer(salon) && missingForListing(salon).length === 0;

const salonUrl = (salon) => `${FRONTEND_URL}/salons/${salon.id}`;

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

const FILTERS = { tab: (value) => ['needs_verification', 'needs_payment', 'inactive'].includes(value) };

const Salons = () => {
  // State
  const [{ tab }, setFilters] = useUrlFilters(FILTERS);
  const activeTab = tab || 'all';
  const setActiveTab = (id) => setFilters({ tab: id === 'all' ? '' : id });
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
      needsVerification: 0,
      needsPayment: 0,
    };
    
    const salons = salonsData.data;
    
    return {
      total: salons.length,
      active: salons.filter(s => s.is_active).length,
      needsVerification: salons.filter(s => !s.is_verified).length,
      needsPayment: salons.filter(s => !s.registration_fee_paid).length,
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
    const confirmed = await confirm({
      title: 'Send payment reminder?',
      message: `Send to ${salon.email}?`,
      confirmLabel: 'Send reminder',
    });
    if (!confirmed) return;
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
    const confirmed = await confirm({
      title: 'Resend approval email?',
      message: `Send to ${salon.email}?`,
      confirmLabel: 'Send email',
    });
    if (!confirmed) return;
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
          : `Custom registration fee set to ${formatINR(value)}`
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
      maxWidth: NAME_WIDTH,
      title: (salon) => `${salon.business_name}, ${salon.city}, ${salon.state}`,
      cell: (salon) => (
        <div>
          <button
            type="button"
            onClick={() => openDetailModal(salon)}
            className="max-w-full text-left font-semibold text-gray-900 hover:text-blue-600 hover:underline max-lg:min-h-8 lg:truncate"
          >
            {salon.business_name}
          </button>
          <div className="text-sm text-gray-500">
            {salon.city}, {salon.state}
          </div>
          {isBuyer(salon) && <Badge variant="info" size="sm" className="mt-1">Regular Buyer</Badge>}
        </div>
      )
    },
    {
      header: 'Owner / contact',
      mobile: 'wide',
      accessor: 'contact',
      maxWidth: 'clamp(9rem, 14vw, 18rem)',
      title: (salon) => [ownerName(salon), salon.phone, salon.email].filter(Boolean).join(', '),
      cell: (salon) => (
        <div className="text-sm text-gray-600">
          {ownerName(salon) && <div className="font-medium text-gray-900">{ownerName(salon)}</div>}
          <div>{salon.phone || 'No phone'}</div>
          <div>{displayEmail(salon.email)}</div>
        </div>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      cell: (salon) => (
        <div className="flex flex-col gap-1">
          <StatusBadge status={salon.is_active ? 'active' : 'inactive'} className="w-fit" />
          <StatusBadge status={salon.is_verified ? 'verified' : 'not_verified'} className="w-fit" />
        </div>
      )
    },
    {
      header: 'Payment',
      accessor: 'registration_fee_paid',
      cell: (salon) => (
        <StatusBadge status={salon.registration_fee_paid ? 'paid' : 'unpaid'} className="w-fit" />
      )
    },
    {
      header: 'Actions',
      mobile: 'actions',
      accessor: 'actions',
      cell: (salon) => (
        <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => openDetailModal(salon)}>
          View
        </Button>
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${salon.business_name}`} />}>
          {isListed(salon) && (
            <>
              <DropdownItem
                icon={ExternalLink}
                label="Visit Salon"
                onClick={() => window.open(salonUrl(salon), '_blank', 'noopener,noreferrer')}
              />
              <DropdownDivider />
            </>
          )}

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
        </div>
      )
    }
  ];

  const isFiltered = Boolean(searchQuery) || activeTab !== 'all';
  const clearFilters = () => {
    setSearchQuery('');
    setActiveTab('all');
  };

  const tabs = [
    { value: 'all', label: 'All Salons', count: stats.total },
    { value: 'needs_verification', label: 'Needs Verification', count: stats.needsVerification },
    { value: 'needs_payment', label: 'Needs Payment', count: stats.needsPayment },
    { value: 'inactive', label: 'Inactive', count: stats.total - stats.active },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      {/* Header */}
      <PageHeader title="Salon Management" subtitle="Monitor and manage all salons in the network" />

      {/* Tabs & Search */}
      <Card className="lg:p-4">
        <div className="flex flex-col lg:flex-row gap-3 lg:gap-4 items-start lg:items-center justify-between">
          <FilterChips
            label="Show"
            options={tabs}
            value={activeTab}
            onChange={setActiveTab}
            className="w-full lg:w-auto"
          />
          <SearchInput
            label="Search salons"
            placeholder="Name, email, phone or city"
            value={searchQuery}
            onChange={setSearchQuery}
            className="w-full lg:w-72"
          />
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
        footer={selectedSalon && (
          <div className="form-actions">
            {isListed(selectedSalon) && (
              <a
                href={salonUrl(selectedSalon)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 border-gray-300 px-4 text-gray-700 hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2 sm:mr-auto"
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
                Visit
              </a>
            )}
            <Button
              variant="outline"
              onClick={async () => {
                if (await handleToggleVerification(selectedSalon)) setIsDetailModalOpen(false);
              }}
              disabled={isChangingStatus}
            >
              {selectedSalon.is_verified ? 'Unverify' : 'Verify'}
            </Button>
            <Button
              variant={selectedSalon.is_active ? 'danger' : 'primary'}
              onClick={async () => {
                if (await handleToggleActive(selectedSalon)) setIsDetailModalOpen(false);
              }}
              disabled={isChangingStatus}
            >
              {selectedSalon.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          </div>
        )}
      >
        {selectedSalon && (
          <div className="space-y-4 lg:space-y-6">
            <SalonBasics salon={selectedSalon} />
            <SalonDocuments salon={selectedSalon} agreement={selectedSalon.agreement_document_url} />
            <SalonHours hours={selectedSalon.documents?.business_hours} />
            <SalonFacilities facilities={selectedSalon.facilities || selectedSalon.documents?.facilities} />

            <DetailSection title="Status">
              <div className="flex flex-wrap gap-2 rounded-lg bg-gray-50 p-3 sm:p-4">
                <StatusBadge status={selectedSalon.is_active ? 'active' : 'inactive'} />
                <StatusBadge status={selectedSalon.is_verified ? 'verified' : 'not_verified'} />
                <StatusBadge
                  status={selectedSalon.registration_fee_paid ? 'paid' : 'unpaid'}
                  label={selectedSalon.registration_fee_paid ? 'Registration fee paid' : 'Registration fee unpaid'}
                />
              </div>
              <div className="mt-4 flex items-end gap-2">
                <Input
                  label="Custom registration fee (₹)"
                  type="number"
                  min="0"
                  step="0.01"
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  placeholder={`Default (${isBuyer(selectedSalon) ? 'regular buyer' : 'vendor'} fee)`}
                  disabled={selectedSalon.registration_fee_paid}
                  aria-describedby="custom-fee-help"
                />
                <Button
                  variant="outline"
                  onClick={handleSaveCustomFee}
                  disabled={savingFee || selectedSalon.registration_fee_paid}
                >
                  {savingFee ? 'Saving...' : 'Save fee'}
                </Button>
              </div>
              <p id="custom-fee-help" className="mt-1 text-xs text-gray-600">
                {selectedSalon.registration_fee_paid
                  ? 'The fee is already paid, so it can no longer be changed.'
                  : 'Leave blank to use the platform default. Enter 0 to waive the fee for this account.'}
              </p>
            </DetailSection>

            <DetailSection title="History">
              <DetailList
                rows={[
                  ['Average rating', selectedSalon.average_rating?.toFixed(1)],
                  ['Total reviews', selectedSalon.total_reviews || 0],
                  (selectedSalon.rm_profiles || selectedSalon.profiles) && [
                    'Added by',
                    selectedSalon.rm_profiles
                      ? `${selectedSalon.rm_profiles.profiles?.full_name || 'Unknown'} (RM)`
                      : 'Self-registered',
                  ],
                  ['Created', formatDateTime(selectedSalon.created_at)],
                  selectedSalon.approved_at && ['Approved', formatDateTime(selectedSalon.approved_at)],
                  selectedSalon.registration_paid_at && ['Fee paid', formatDateTime(selectedSalon.registration_paid_at)],
                ]}
              />
            </DetailSection>
          </div>
        )}
      </Modal>

    </div>
  );
};

export default Salons;
