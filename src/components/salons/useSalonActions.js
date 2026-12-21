import { useState } from 'react';
import { toast } from 'react-toastify';
import {
  useUpdateSalonMutation,
  useToggleSalonStatusMutation,
  useSendPaymentReminderMutation,
  useResendApprovalEmailMutation,
} from '../../services/api/salonApi';
import { useConfirm } from '../../hooks/useConfirm';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL || 'http://localhost:3000';

// Business buyers are never listed on the public site; everyone else is listed
// only while active, verified and paid.
export const isBuyer = (salon) => salon.salon_type === 'regular_buyer';

const missingForListing = (salon) =>
  [
    !salon.is_active && 'activated',
    !salon.is_verified && 'verified',
    !salon.registration_fee_paid && 'paid for (registration fee)',
  ].filter(Boolean);

export const isListed = (salon) => !isBuyer(salon) && missingForListing(salon).length === 0;

export const salonUrl = (salon) => `${FRONTEND_URL}/salons/${salon.id}`;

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

/** Status changes and emails for a salon, shared by the salon list and the salon page. */
export const useSalonActions = () => {
  const confirm = useConfirm();
  const [updateSalon, { isLoading: isUpdatingSalon }] = useUpdateSalonMutation();
  const [toggleStatus, { isLoading: isTogglingStatus }] = useToggleSalonStatusMutation();
  const [sendPaymentReminder] = useSendPaymentReminderMutation();
  const [resendApprovalEmail] = useResendApprovalEmailMutation();
  const [sendingReminder, setSendingReminder] = useState(null);
  const [resendingEmail, setResendingEmail] = useState(null);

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

  const toggleVerification = async (salon) => {
    if (salon.is_verified && !(await confirmHiding(salon, 'Unverify'))) return;
    const changes = { is_verified: !salon.is_verified };
    try {
      await updateSalon({ salonId: salon.id, data: changes }).unwrap();
      toast.success(statusMessage(salon, changes));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update verification status'));
    }
  };

  const toggleActive = async (salon) => {
    if (salon.is_active && !(await confirmHiding(salon, 'Deactivate'))) return;
    const changes = { is_active: !salon.is_active };
    try {
      await toggleStatus({ salonId: salon.id, isActive: changes.is_active }).unwrap();
      toast.success(statusMessage(salon, changes));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update salon status'));
    }
  };

  const sendReminder = async (salon) => {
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

  const resendApproval = async (salon) => {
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

  return {
    toggleVerification,
    toggleActive,
    sendReminder,
    resendApproval,
    isChangingStatus: isUpdatingSalon || isTogglingStatus,
    sendingReminder,
    resendingEmail,
  };
};
