/**
 * Coupons.jsx - Admin Coupon Management Page
 *
 * CRUD management for code-based coupons (platform-wide + salon-scoped):
 * - Table with scope/status filters and code/title search
 * - Create / Edit modal (admin form: scope, salon picker, funded-by)
 * - Deactivate (soft delete — keeps redemption history)
 *
 * Follows the same patterns as Products.jsx (Card, Table, Modal, Badge, Button).
 */

import { useState, useMemo } from 'react';
import {
  useGetCouponsQuery,
  useCreateCouponMutation,
  useUpdateCouponMutation,
  useDeactivateCouponMutation,
} from '../services/api/couponApi';
import { useGetSalonDirectoryQuery } from '../services/api/salonApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Badge, StatusBadge } from '../components/common/Badge';
import { SearchInput } from '../components/common/SearchInput';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { Copy, Pencil } from 'lucide-react';
import { toast } from 'react-toastify';
import { useConfirm } from '../hooks/useConfirm';
import { usePagination } from '../hooks/usePagination';
import { useVisibleErrors } from '../hooks/useVisibleErrors';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate, formatINR, isoToLocalInput, localInputToIso } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { buildTablePagination, paginateClient } from '../utils/pagination';


// =====================================================
// HELPERS (shared display/formatting)
// =====================================================

/** Render the discount summary, e.g. "20% · max ₹300 · min ₹500" or "₹150". */
const formatDiscount = (c) => {
  const base = c.discount_type === 'percentage'
    ? `${Number(c.discount_value)}%`
    : formatINR(c.discount_value);
  const parts = [base];
  if (c.max_discount_cap != null) parts.push(`max ${formatINR(c.max_discount_cap)}`);
  if (c.min_order_amount != null) parts.push(`min ${formatINR(c.min_order_amount)}`);
  return parts.join(' · ');
};

/** What the coupon applies to and who can use it, e.g. "Service price · First booking only". */
const formatLimits = (c) => {
  const isProduct = c.applies_to === 'product';
  const appliesTo =
    { service: 'Service price', convenience_fee: 'Convenience fee', product: 'Product order' }[c.applies_to] || c.applies_to;
  const firstTime = {
    platform: isProduct ? 'First product order only' : 'First booking only',
    vendor: 'First booking at the salon only',
  }[c.first_time_scope];
  return [appliesTo, firstTime].filter(Boolean).join(' · ');
};

const formatValidity = (c) => {
  const from = c.valid_from && `From ${formatDate(c.valid_from)}`;
  if (!c.valid_until) return from ? `${from}, no expiry` : 'No expiry';
  return c.valid_from ? `${formatDate(c.valid_from)} to ${formatDate(c.valid_until)}` : `Until ${formatDate(c.valid_until)}`;
};

/** What customers see today. For display only: the filter still follows the on/off switch. */
const couponStatus = (c) => {
  if (!c.is_active) return 'inactive';
  const now = new Date();
  if (c.valid_until && new Date(c.valid_until) < now) return 'expired';
  if (c.valid_from && new Date(c.valid_from) > now) return 'scheduled';
  return 'active';
};



// =====================================================
// INITIAL FORM STATE
// =====================================================
const EMPTY_FORM = {
  code: '',
  title: '',
  scope: 'platform',
  salon_id: '',
  funded_by: 'platform',
  applies_to: 'service',
  discount_type: 'percentage',
  discount_value: '',
  max_discount_cap: '',
  min_order_amount: '',
  first_time_scope: '', // '' = anyone
  usage_limit_total: '',
  usage_limit_per_user: '1',
  valid_from: '',
  valid_until: '',
  is_active: true,
  show_in_shop: false,
};


// Mirrors the server's own rules.
const findErrors = (form) => {
  const errs = {};
  const code = form.code.trim();
  if (!code) errs.code = 'Code is required';
  else if (code.length < 3 || code.length > 40) errs.code = 'Code must be 3–40 characters';
  if (!form.title.trim()) errs.title = 'Title is required';

  const val = parseFloat(form.discount_value);
  if (!form.discount_value || Number.isNaN(val) || val <= 0) {
    errs.discount_value = 'Value must be greater than 0';
  } else if (form.discount_type === 'percentage' && val > 100) {
    errs.discount_value = 'Percentage cannot exceed 100';
  }

  if (form.scope === 'vendor' && !form.salon_id) {
    errs.salon_id = 'Select a salon for a salon-scoped coupon';
  }

  if (form.valid_from && form.valid_until && new Date(form.valid_until) < new Date(form.valid_from)) {
    errs.valid_until = 'Valid until must be after valid from';
  }
  return errs;
};

// =====================================================
// COMPONENT
// =====================================================
const Coupons = () => {
  // ---- Filters ----
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // ---- API Hooks ----
  const confirm = useConfirm();
  const { data: couponsData, tableProps } = listState(
    useGetCouponsQuery({ scope: scopeFilter || undefined })
  );
  const coupons = useMemo(() => couponsData || [], [couponsData]);
  const { data: salonsData } = useGetSalonDirectoryQuery();
  const [createCoupon, { isLoading: isCreating }] = useCreateCouponMutation();
  const [updateCoupon, { isLoading: isUpdating }] = useUpdateCouponMutation();
  const [deactivateCoupon, { isLoading: isDeactivating }] = useDeactivateCouponMutation();

  const salons = useMemo(() => salonsData?.data || [], [salonsData]);
  const salonNameById = useMemo(
    () => Object.fromEntries(salons.map((s) => [s.id, s.business_name])),
    [salons]
  );

  // ---- Client-side filtering (status + search; scope is server-side) ----
  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      if (statusFilter === 'active' && !c.is_active) return false;
      if (statusFilter === 'inactive' && c.is_active) return false;
      if (q && !(`${c.code} ${c.title}`.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [coupons, statusFilter, searchQuery]);

  const { currentPage, onPageChange, pageSize } = usePagination(searchQuery, scopeFilter, statusFilter);
  const pageOfCoupons = paginateClient(filteredCoupons, currentPage, pageSize);

  const hasFilters = Boolean(searchQuery.trim() || scopeFilter || statusFilter);
  const clearFilters = () => {
    setSearchQuery('');
    setScopeFilter('');
    setStatusFilter('');
  };

  // ---- Modal / Form State ----
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedCoupon, setSelectedCoupon] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [initialForm, setInitialForm] = useState(EMPTY_FORM);
  const isDirty = hasChanges(form, initialForm);
  const { formRef, errorProps, checkForm, reset: resetErrors } = useVisibleErrors(findErrors(form));

  const startForm = (values, coupon = null) => {
    setForm(values);
    setInitialForm(values);
    setSelectedCoupon(coupon);
    resetErrors();
  };
  const closeForm = () => {
    setIsCreateModalOpen(false);
    setIsEditModalOpen(false);
  };

  const updateField = (field, value) => setForm((prev) => {
    const next = { ...prev, [field]: value };
    // Product coupons are always platform-wide — there's no vendor-owned
    // product catalog to scope one to (backend enforces the same rule).
    if (field === 'applies_to' && value === 'product') {
      next.scope = 'platform';
      next.salon_id = '';
      if (next.first_time_scope === 'vendor') next.first_time_scope = '';
    }
    // Only product coupons can be advertised in the shop (backend rule).
    if (field === 'applies_to' && value !== 'product') next.show_in_shop = false;
    return next;
  });

  // ---- Payload builders ----
  const numOrNull = (v) => (v === '' || v === null ? null : Number(v));

  const buildCreatePayload = () => {
    const payload = {
      code: form.code.trim().toUpperCase(),
      title: form.title.trim(),
      scope: form.scope,
      funded_by: form.funded_by,
      applies_to: form.applies_to,
      discount_type: form.discount_type,
      discount_value: Number(form.discount_value),
      max_discount_cap: numOrNull(form.max_discount_cap),
      min_order_amount: numOrNull(form.min_order_amount),
      first_time_scope: form.first_time_scope || null,
      usage_limit_total: numOrNull(form.usage_limit_total),
      usage_limit_per_user: numOrNull(form.usage_limit_per_user),
      valid_from: localInputToIso(form.valid_from),
      valid_until: localInputToIso(form.valid_until),
      show_in_shop: form.show_in_shop,
    };
    if (form.scope === 'vendor') payload.salon_id = form.salon_id;
    return payload;
  };

  // CouponUpdate — code & scope are immutable, only send mutable fields.
  const buildUpdatePayload = () => ({
    title: form.title.trim(),
    discount_value: Number(form.discount_value),
    max_discount_cap: numOrNull(form.max_discount_cap),
    min_order_amount: numOrNull(form.min_order_amount),
    usage_limit_total: numOrNull(form.usage_limit_total),
    usage_limit_per_user: numOrNull(form.usage_limit_per_user),
    valid_until: localInputToIso(form.valid_until),
    is_active: form.is_active,
    ...(form.applies_to === 'product' && { show_in_shop: form.show_in_shop }),
  });


  // =====================================================
  // HANDLERS
  // =====================================================

  const errorMessage = (error, fallback) =>
    error?.status === 409
      ? 'An active coupon with this code already exists.'
      : getApiErrorMessage(error, fallback);

  const confirmDeactivate = (code) =>
    confirm({
      title: `Deactivate ${code}?`,
      message: 'The code stops working for customers straight away. Its redemption history is kept.',
      confirmLabel: 'Deactivate coupon',
      tone: 'danger',
    });

  const handleCreate = async () => {
    if (!checkForm()) return;
    try {
      await createCoupon(buildCreatePayload()).unwrap();
      toast.success('Coupon created successfully');
      closeForm();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to create coupon'));
    }
  };

  const handleOpenEdit = (coupon) => {
    startForm({
      code: coupon.code || '',
      title: coupon.title || '',
      scope: coupon.scope || 'platform',
      salon_id: coupon.salon_id || '',
      funded_by: coupon.funded_by || 'platform',
      applies_to: coupon.applies_to || 'service',
      discount_type: coupon.discount_type || 'percentage',
      discount_value: coupon.discount_value ?? '',
      max_discount_cap: coupon.max_discount_cap ?? '',
      min_order_amount: coupon.min_order_amount ?? '',
      first_time_scope: coupon.first_time_scope || '',
      usage_limit_total: coupon.usage_limit_total ?? '',
      usage_limit_per_user: coupon.usage_limit_per_user ?? '',
      valid_from: isoToLocalInput(coupon.valid_from),
      valid_until: isoToLocalInput(coupon.valid_until),
      is_active: coupon.is_active ?? true,
      show_in_shop: coupon.show_in_shop ?? false,
    }, coupon);
    setIsEditModalOpen(true);
  };

  const handleUpdate = async () => {
    if (!selectedCoupon || !checkForm()) return;
    if (initialForm.is_active && !form.is_active && !(await confirmDeactivate(selectedCoupon.code))) return;
    try {
      await updateCoupon({ couponId: selectedCoupon.id, data: buildUpdatePayload() }).unwrap();
      toast.success('Coupon updated successfully');
      closeForm();
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to update coupon'));
    }
  };

  const handleDeactivate = async (coupon) => {
    if (!(await confirmDeactivate(coupon.code))) return;
    try {
      await deactivateCoupon(coupon.id).unwrap();
      toast.success('Coupon deactivated');
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to deactivate coupon'));
    }
  };

  const handleActivate = async (coupon) => {
    try {
      await updateCoupon({ couponId: coupon.id, data: { is_active: true } }).unwrap();
      toast.success('Coupon activated');
    } catch (error) {
      toast.error(errorMessage(error, 'Failed to activate coupon'));
    }
  };

  const handleCopyCode = async (code) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.info(`Copied "${code}"`);
    } catch {
      toast.error(`Couldn't copy. The code is ${code}`);
    }
  };


  // =====================================================
  // TABLE COLUMNS
  // =====================================================

  const columns = [
    {
      header: 'Coupon',
      mobile: 'title',
      maxWidth: 'clamp(9rem, 14vw, 20rem)',
      title: (row) => `${row.code}: ${row.title}`,
      cell: (row) => (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-gray-900">{row.code}</span>
            {row.show_in_shop && <Badge variant="success" size="sm">In shop</Badge>}
          </div>
          <div className="text-sm text-gray-600">{row.title}</div>
        </div>
      ),
    },
    {
      header: 'Status and validity',
      cell: (row) => (
        <div>
          <StatusBadge status={couponStatus(row)} />
          <div className="mt-1 text-xs text-gray-600">{formatValidity(row)}</div>
        </div>
      ),
    },
    {
      header: 'Scope',
      maxWidth: 'clamp(7rem, 11vw, 16rem)',
      title: (row) => (row.scope === 'platform' ? '' : salonNameById[row.salon_id]),
      cell: (row) =>
        row.scope === 'platform' ? (
          <Badge variant="primary">Platform</Badge>
        ) : (
          <div className="text-gray-700">{salonNameById[row.salon_id] || 'Salon'}</div>
        ),
    },
    {
      header: 'Discount and limits',
      mobile: 'wide',
      wrap: true,
      cell: (row) => (
        <div className="text-gray-700">
          <div>{formatDiscount(row)}</div>
          <div className="text-xs text-gray-500">{formatLimits(row)}</div>
        </div>
      ),
    },
    {
      header: 'Usage',
      cell: (row) => (
        <span className="text-gray-700">
          {row.used_count ?? 0} / {row.usage_limit_total ?? '∞'}
        </span>
      ),
    },
    {
      header: 'Actions',
      mobile: 'corner',
      cell: (row) => (
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${row.code}`} />}>
          <DropdownItem icon={Pencil} label="Edit" onClick={() => handleOpenEdit(row)} />
          <DropdownItem icon={Copy} label="Copy code" onClick={() => handleCopyCode(row.code)} />
          {row.is_active ? (
            <DropdownItem label="Deactivate" variant="error" disabled={isDeactivating} onClick={() => handleDeactivate(row)} />
          ) : (
            <DropdownItem label="Activate" variant="success" disabled={isUpdating} onClick={() => handleActivate(row)} />
          )}
        </Dropdown>
      ),
    },
  ];


  // =====================================================
  // COUPON FORM JSX (plain variable, not a component — avoids remount on keystroke)
  // =====================================================

  const isEdit = isEditModalOpen;

  const couponFormJSX = (
    <div ref={formRef} className="space-y-4">
      {/* Code / Title */}
      <div className="grid grid-cols-2 gap-3 items-end">
        <Input
          label="Code *"
          value={form.code}
          onChange={(e) => updateField('code', e.target.value.toUpperCase())}
          placeholder="SAVE20"
          disabled={isEdit}
          {...errorProps('code')}
          maxLength={40}
        />
        <Input
          label="Title *"
          value={form.title}
          onChange={(e) => updateField('title', e.target.value)}
          placeholder="20% off services"
          {...errorProps('title')}
        />
      </div>

      {/* Scope (immutable on edit; forced platform for product coupons) */}
      <Select
        label="Scope"
        value={form.scope}
        onChange={(e) => updateField('scope', e.target.value)}
        disabled={isEdit || form.applies_to === 'product'}
        options={[
          { value: 'platform', label: 'Platform-wide (any salon)' },
          { value: 'vendor', label: 'Specific salon' },
        ]}
        help={form.applies_to === 'product' ? 'Product coupons are always platform-wide.' : undefined}
      />
      {form.scope === 'vendor' && (
        <Select
          label="Salon *"
          value={form.salon_id}
          onChange={(e) => updateField('salon_id', e.target.value)}
          disabled={isEdit}
          {...errorProps('salon_id')}
          options={[
            { value: '', label: 'Select a salon…' },
            ...salons.map((s) => ({ value: s.id, label: s.business_name })),
          ]}
        />
      )}

      {/* Funded by */}
      <Select
        label="Funded by"
        value={form.funded_by}
        onChange={(e) => updateField('funded_by', e.target.value)}
        disabled={isEdit}
        options={[
          { value: 'platform', label: 'Platform' },
          { value: 'vendor', label: 'Vendor' },
        ]}
        help="Who absorbs the discount cost (settlement)."
      />

      {/* Applies to */}
      <Select
        label="Applies to"
        value={form.applies_to}
        onChange={(e) => updateField('applies_to', e.target.value)}
        disabled={isEdit}
        options={[
          { value: 'service', label: 'Service price (pay at salon)' },
          { value: 'convenience_fee', label: 'Convenience fee (pay now)' },
          { value: 'product', label: 'Product order (checkout)' },
        ]}
      />

      {/* Discount type + value */}
      <div className="grid grid-cols-2 gap-3 items-end">
        <Select
          label="Discount type"
          value={form.discount_type}
          onChange={(e) => updateField('discount_type', e.target.value)}
          disabled={isEdit}
          options={[
            { value: 'percentage', label: 'Percentage (%)' },
            { value: 'flat_amount', label: 'Flat amount (₹)' },
          ]}
        />
        <Input
          label={form.discount_type === 'percentage' ? 'Value (%) *' : 'Value (₹) *'}
          type="number"
          min="0"
          step="0.01"
          value={form.discount_value}
          onChange={(e) => updateField('discount_value', e.target.value)}
          {...errorProps('discount_value')}
        />
      </div>

      {/* Caps */}
      <div className="grid grid-cols-2 gap-3 items-end">
        <Input
          label="Max discount cap (₹)"
          type="number"
          min="0"
          step="0.01"
          value={form.max_discount_cap}
          onChange={(e) => updateField('max_discount_cap', e.target.value)}
          placeholder="e.g. 300 (for 'upto X%')"
        />
        <Input
          label="Minimum order amount (₹)"
          type="number"
          min="0"
          step="0.01"
          value={form.min_order_amount}
          onChange={(e) => updateField('min_order_amount', e.target.value)}
        />
      </div>

      {/* First-time restriction */}
      <Select
        label="First-time only"
        value={form.first_time_scope}
        onChange={(e) => updateField('first_time_scope', e.target.value)}
        disabled={isEdit}
        options={form.applies_to === 'product' ? [
          { value: '', label: 'Anyone' },
          { value: 'platform', label: 'First product order' },
        ] : [
          { value: '', label: 'Anyone' },
          { value: 'platform', label: 'First booking on platform' },
          { value: 'vendor', label: 'First booking at this salon' },
        ]}
      />

      {/* Usage limits */}
      <div className="grid grid-cols-2 gap-3 items-end">
        <Input
          label="Usage limit (total)"
          type="number"
          min="0"
          value={form.usage_limit_total}
          onChange={(e) => updateField('usage_limit_total', e.target.value)}
          placeholder="Blank = unlimited"
        />
        <Input
          label="Per user"
          type="number"
          min="0"
          value={form.usage_limit_per_user}
          onChange={(e) => updateField('usage_limit_per_user', e.target.value)}
          placeholder="Blank = unlimited"
        />
      </div>

      {/* Validity: a date with a time needs the full width of a phone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Input
          label="Valid from"
          type="datetime-local"
          value={form.valid_from}
          onChange={(e) => updateField('valid_from', e.target.value)}
          disabled={isEdit}
        />
        <Input
          label="Valid until"
          type="datetime-local"
          value={form.valid_until}
          onChange={(e) => updateField('valid_until', e.target.value)}
          {...errorProps('valid_until')}
        />
      </div>

      {form.applies_to === 'product' && (
        <label className="flex items-start gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.show_in_shop}
            onChange={(e) => updateField('show_in_shop', e.target.checked)}
            className="mt-0.5 h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
          />
          <span>
            <span className="block text-sm font-medium text-gray-700">Show in shop</span>
            <span className="block text-xs text-gray-500">
              Advertised on the shop page and product pages. A hidden code still works at checkout for anyone who has it.
            </span>
          </span>
        </label>
      )}

      {/* Active toggle (edit only) */}
      {isEdit && (
        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => updateField('is_active', e.target.checked)}
            className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
          />
          <span className="text-sm font-medium text-gray-700">Active</span>
        </label>
      )}
    </div>
  );


  // =====================================================
  // RENDER
  // =====================================================

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Coupons"
        subtitle={`Manage code-based discounts${couponsData ? ` (${filteredCoupons.length} coupon${filteredCoupons.length !== 1 ? 's' : ''})` : ''}`}
        actions={
          <Button variant="primary" onClick={() => { startForm(EMPTY_FORM); setIsCreateModalOpen(true); }}>
            + Add Coupon
          </Button>
        }
      />

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end sm:gap-3 lg:p-4">
          <SearchInput
            label="Search coupons"
            placeholder="Search by code or title"
            value={searchQuery}
            onChange={setSearchQuery}
            className="max-sm:col-span-2 sm:flex-1"
          />
          <div className="min-w-0 sm:w-40">
            <Select
              label="Scope"
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              options={[
                { value: '', label: 'All Scopes' },
                { value: 'platform', label: 'Platform' },
                { value: 'vendor', label: 'Vendor' },
              ]}
            />
          </div>
          <div className="min-w-0 sm:w-40">
            <Select
              label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
              ]}
            />
          </div>
        </div>
      </Card>

      {/* Table */}
      <Card flush>
        <Table
          {...tableProps}
          columns={columns}
          onRowClick={handleOpenEdit}
          data={pageOfCoupons}
          pagination={buildTablePagination(currentPage, filteredCoupons.length, pageSize)}
          onPageChange={onPageChange}
          emptyText={hasFilters ? 'No coupons match your filters' : 'No coupons yet. Use "Add Coupon" to create one.'}
          onClearFilters={hasFilters ? clearFilters : undefined}
        />
      </Card>

      {/* Create Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={closeForm}
        isDirty={isDirty}
        isBusy={isCreating}
        title="Add New Coupon"
        size="lg"
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleCreate} disabled={isCreating}>
              {isCreating ? 'Creating...' : 'Create Coupon'}
            </Button>
          </div>
        }
      >
        {couponFormJSX}
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={closeForm}
        isDirty={isDirty}
        isBusy={isUpdating}
        title={`Edit: ${selectedCoupon?.code || 'Coupon'}`}
        size="lg"
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleUpdate} disabled={isUpdating}>
              {isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      >
        {couponFormJSX}
      </Modal>
    </div>
  );
};

export default Coupons;
