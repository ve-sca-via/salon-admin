import { ExternalLink, Mail, Power, Send, Shield } from 'lucide-react';
import { Dropdown, DropdownItem, DropdownDivider, DropdownTrigger } from '../common/Dropdown';
import { isListed, salonUrl } from './useSalonActions';

/** The ⋮ menu for one salon, on the salon list and the salon page. `actions` is useSalonActions(). */
export const SalonActionsMenu = ({ salon, actions }) => (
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
      onClick={() => actions.toggleVerification(salon)}
      variant={salon.is_verified ? 'warning' : 'success'}
      disabled={actions.isChangingStatus}
    />

    <DropdownItem
      icon={Power}
      label={salon.is_active ? 'Deactivate Salon' : 'Activate Salon'}
      onClick={() => actions.toggleActive(salon)}
      variant={salon.is_active ? 'error' : 'success'}
      disabled={actions.isChangingStatus}
    />

    {!salon.registration_fee_paid && (
      <>
        <DropdownDivider />
        <DropdownItem
          icon={Send}
          label={actions.sendingReminder === salon.id ? 'Sending...' : 'Send Payment Reminder'}
          onClick={() => actions.sendReminder(salon)}
          variant="warning"
          disabled={actions.sendingReminder === salon.id}
        />
      </>
    )}

    {/* The vendor still has no account, so they never used (or never got)
        the registration link that approval emails them. */}
    {!salon.vendor_id && salon.join_request_id && (
      <DropdownItem
        icon={Mail}
        label={actions.resendingEmail === salon.id ? 'Sending...' : 'Resend Approval Email'}
        onClick={() => actions.resendApproval(salon)}
        variant="warning"
        disabled={actions.resendingEmail === salon.id}
      />
    )}
  </Dropdown>
);
