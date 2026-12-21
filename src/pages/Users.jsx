import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { 
  useGetAllUsersQuery, 
  useCreateUserMutation, 
  useUpdateUserMutation, 
  useDeleteUserMutation 
} from '../services/api/userApi';
import { salonApi } from '../services/api/salonApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { Table } from '../components/common/Table';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Dropdown, DropdownDivider, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { StatusBadge } from '../components/common/Badge';
import { SearchInput } from '../components/common/SearchInput';
import { Pencil, Trash2, UserCheck, UserX } from 'lucide-react';
import { toast } from 'react-toastify';
import { ROLES, ROLE_LABELS, CREATABLE_ROLES } from '../config/constants';
import { usePagination } from '../hooks/usePagination';
import { buildTablePagination } from '../utils/pagination';
import { MOBILE_LENGTH, mobileError, toLocalMobile } from '../utils/phone';
import { displayEmail } from '../utils/displayEmail';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { suspendMessage } from '../utils/suspendMessage';
import { useConfirm } from '../hooks/useConfirm';

const EMPTY_CREATE_FORM = {
  email: '',
  password: '',
  full_name: '',
  phone: '',
  role: ROLES.RELATIONSHIP_MANAGER,
  age: '',
  gender: '',
};

const generateStrongPassword = () => {
  const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lowercase = 'abcdefghijkmnpqrstuvwxyz';
  const numbers = '23456789';
  const special = '@#$!&';
  
  // Ensure at least one of each required type
  let password = '';
  password += uppercase[Math.floor(Math.random() * uppercase.length)];
  password += lowercase[Math.floor(Math.random() * lowercase.length)];
  password += numbers[Math.floor(Math.random() * numbers.length)];
  password += special[Math.floor(Math.random() * special.length)];
  
  // Fill remaining characters randomly
  const allChars = uppercase + lowercase + numbers + special;
  for (let i = 4; i < 12; i++) {
    password += allChars[Math.floor(Math.random() * allChars.length)];
  }
  
  // Shuffle the password
  return password.split('').sort(() => Math.random() - 0.5).join('');
};

const newCreateForm = () => ({ ...EMPTY_CREATE_FORM, password: generateStrongPassword() });

/** An RM opens their RM page; a vendor or business buyer opens their salon. */
const pageOf = (user) => {
  if (user.user_role === 'relationship_manager') return `/rm-management/${user.id}`;
  if (user.salon_id) return `/salons/${user.salon_id}`;
  return null;
};

const STATUS_FILTERS = [
  { value: '', label: 'All Statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
];

const editFormOf = (user) => ({
  full_name: user?.full_name || '',
  // Stored numbers are E.164 (+919876543210); edit them as the 10 digits the
  // admin typed, and let the backend normalise on the way back.
  phone: toLocalMobile(user?.phone),
});

export const Users = () => {
  const navigate = useNavigate();
  // RTK Query hooks
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, page, pageSize } = usePagination(roleFilter, statusFilter, search);

  const queryArgs = {
    role: roleFilter || undefined,
    page,
    limit: pageSize,
    search: search || undefined,
    is_active: statusFilter ? statusFilter === 'active' : undefined,
  };

  const confirm = useConfirm();
  const { data: usersData, tableProps } = listState(
    useGetAllUsersQuery(queryArgs, { refetchOnMountOrArgChange: true })
  );
  const [createUserMutation, { isLoading: isCreating }] = useCreateUserMutation();
  const [updateUserMutation, { isLoading: isUpdating }] = useUpdateUserMutation();
  const [deleteUserMutation, { isLoading: isDeleting }] = useDeleteUserMutation();
  const dispatch = useDispatch();

  const users = usersData?.data || [];
  const tablePagination = buildTablePagination(
    currentPage,
    usersData?.total ?? 0,
    pageSize
  );
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  // In the address, so other pages can link straight to the form.
  const [searchParams, setSearchParams] = useSearchParams();
  const isCreateModalOpen = searchParams.get('create') === 'rm';
  const setIsCreateModalOpen = (isOpen) =>
    setSearchParams(
      (params) => {
        if (isOpen) params.set('create', 'rm');
        else params.delete('create');
        return params;
      },
      { replace: true }
    );
  const [selectedUser, setSelectedUser] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});
  const [createForm, setCreateForm] = useState(newCreateForm);
  const [initialCreateForm, setInitialCreateForm] = useState(createForm);
  const [showPassword, setShowPassword] = useState(false);
  const [formErrors, setFormErrors] = useState({});

  const validatePassword = (password) => {
    const errors = [];
    if (password.length < 8) {
      errors.push('at least 8 characters');
    }
    if (!/[A-Z]/.test(password)) {
      errors.push('one uppercase letter');
    }
    if (!/[a-z]/.test(password)) {
      errors.push('one lowercase letter');
    }
    if (!/[0-9]/.test(password)) {
      errors.push('one number');
    }
    return errors;
  };

  const handleCreateUser = async () => {
    // Clear previous errors
    setFormErrors({});
    const errors = {};

    // Validation
    if (!createForm.email) {
      errors.email = 'Email is required';
    } else {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(createForm.email)) {
        errors.email = 'Please enter a valid email address';
      }
    }

    if (!createForm.password) {
      errors.password = 'Password is required';
    } else {
      const passwordErrors = validatePassword(createForm.password);
      if (passwordErrors.length > 0) {
        errors.password = `Password must contain ${passwordErrors.join(', ')}`;
      }
    }

    if (!createForm.full_name || createForm.full_name.trim() === '') {
      errors.full_name = 'Full name is required';
    }

    // Age validation
    if (!createForm.age) {
      errors.age = 'Age is required';
    } else {
      const ageNum = parseInt(createForm.age);
      if (isNaN(ageNum) || ageNum < 18 || ageNum > 100) {
        errors.age = 'Age must be between 18 and 100';
      }
    }

    // Gender validation
    if (!createForm.gender) {
      errors.gender = 'Gender is required';
    }

    // Phone validation (optional field, but exactly 10 digits when given).
    // "At least 10" used to let 11+ digits through to profiles.phone, whose own
    // CHECK allows up to 15 - so an RM could be saved with an unreachable number.
    const phoneError = mobileError(createForm.phone);
    if (phoneError) {
      errors.phone = phoneError;
    }

    // Role validation
    if (createForm.role === ROLES.ADMIN) {
      errors.role = 'You cannot create admin users';
    }

    // If there are validation errors, show them and return
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error('Please fix the form errors before submitting');
      return;
    }

    try {
      await createUserMutation(createForm).unwrap();
      toast.success(`${ROLE_LABELS[createForm.role]} created successfully!`);
      setIsCreateModalOpen(false);
    } catch (error) {
      // Handle specific error cases
      let errorMessage = 'Failed to create user';
      
      if (error?.data?.detail) {
        const detail = error.data.detail;
        
        // Check for duplicate email error (backend returns "User with email X already exists")
        if (typeof detail === 'string') {
          if (detail.toLowerCase().includes('already exists')) {
            errorMessage = 'A user with this email already exists. Please use a different email address.';
          } else if (detail.toLowerCase().includes('duplicate') ||
              detail.toLowerCase().includes('unique constraint')) {
            errorMessage = 'A user with this email already exists. Please use a different email address.';
          } else if (detail.toLowerCase().includes('invalid email')) {
            errorMessage = 'The email address format is invalid.';
          } else if (detail.toLowerCase().includes('password')) {
            errorMessage = 'Password does not meet requirements.';
          } else {
            errorMessage = detail;
          }
        }
      } else if (error?.status === 409) {
        errorMessage = 'A user with this email already exists. Please use a different email address.';
      } else if (error?.status === 400) {
        // Check if the error message contains info about duplicate email
        const errorText = JSON.stringify(error);
        if (errorText.toLowerCase().includes('already exists')) {
          errorMessage = 'A user with this email already exists. Please use a different email address.';
        } else {
          errorMessage = 'Invalid input. Please check all fields and try again.';
        }
      } else if (error?.status === 500) {
        errorMessage = 'Server error. Please try again later.';
      }
      
      toast.error(errorMessage);
    }
  };

  const openCreateModal = () => {
    const form = newCreateForm();
    setCreateForm(form);
    setInitialCreateForm(form);
    setShowPassword(false);
    setFormErrors({});
    setIsCreateModalOpen(true);
  };

  const handleEdit = (user) => {
    setSelectedUser(user);
    setEditForm(editFormOf(user));
    setEditErrors({});
    setIsEditModalOpen(true);
  };

  const handleUpdate = async () => {
    const phoneError = mobileError(editForm.phone);
    if (phoneError) {
      setEditErrors({ phone: phoneError });
      return;
    }

    try {
      await updateUserMutation({
        userId: selectedUser.id,
        data: editForm
      }).unwrap();
      toast.success('User updated successfully');
      setIsEditModalOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update user'));
    }
  };

  // Suspend / reactivate. A suspended account is refused at login and on its next
  // API call (every request re-checks profiles.is_active), so it takes effect at once.
  // Suspending a salon owner also hides their salon(s); reactivating restores the
  // login only, and the salon is re-listed by hand on the Salons page.
  const handleToggleActive = async (user) => {
    const name = user.full_name || user.email;
    const suspending = user.is_active !== false;
    const isVendor = user.user_role === ROLES.VENDOR;
    const confirmed = await confirm(
      suspending
        ? {
            title: `Suspend ${name}?`,
            message: suspendMessage(name),
            details: isVendor && [
              'Their salon will also be taken off the website and app, so customers can no longer book it.',
              'Existing bookings are not cancelled.',
            ],
            confirmLabel: 'Suspend user',
            tone: 'danger',
          }
        : {
            title: `Reactivate ${name}?`,
            message: 'They will be able to sign in again.',
            details: isVendor && [
              'Their salon stays hidden. Turn it back on from the Salons page when it should be listed again.',
            ],
            confirmLabel: 'Reactivate user',
          }
    );
    if (!confirmed) return;

    try {
      const result = await updateUserMutation({
        userId: user.id,
        data: { is_active: !suspending },
      }).unwrap();
      const hidden = result?.salons_hidden ?? 0;
      if (hidden > 0) {
        dispatch(salonApi.util.invalidateTags(['Salons']));
        toast.success(`User suspended and ${hidden === 1 ? 'their salon' : `${hidden} salons`} hidden`);
      } else {
        toast.success(suspending ? 'User suspended' : 'User reactivated');
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update user'));
    }
  };

  const handleDelete = async (user) => {
    const name = user.full_name || user.email;
    const confirmed = await confirm({
      title: `Delete ${name}?`,
      message: `This permanently deletes the account of ${name} (${displayEmail(user.email, user.phone)}). It cannot be undone.`,
      details: ['To only stop them signing in, suspend the account instead. That can be reversed.'],
      confirmLabel: 'Delete user',
      tone: 'danger',
      requireText: 'DELETE',
    });
    if (!confirmed) return;

    try {
      await deleteUserMutation(user.id).unwrap();
      toast.success('User deleted successfully');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to delete user'));
    }
  };

  const isFiltered = Boolean(search || roleFilter || statusFilter);
  const clearFilters = () => {
    setSearch('');
    setRoleFilter('');
    setStatusFilter('');
  };

  const columns = [
    {
      header: 'Name',
      mobile: 'title',
      accessorKey: 'full_name',
      maxWidth: 'clamp(8rem, 14vw, 22rem)',
      title: (row) => [row.full_name, displayEmail(row.email, row.phone)].filter(Boolean).join(', '),
      cell: (row) => (
        <div>
          {pageOf(row) ? (
            <Link to={pageOf(row)} className="block font-medium text-gray-900 hover:text-blue-700 hover:underline max-lg:min-h-8 lg:truncate">
              {row.full_name || 'N/A'}
            </Link>
          ) : (
            <div className="font-medium text-gray-900">{row.full_name || 'N/A'}</div>
          )}
          <div className="text-sm text-gray-500">{displayEmail(row.email, row.phone)}</div>
        </div>
      ),
    },
    {
      header: 'Role',
      accessorKey: 'user_role',
      wrap: true,
      cell: (row) => ROLE_LABELS[row.user_role] || row.user_role,
    },
    {
      header: 'Phone',
      accessorKey: 'phone',
      cell: (row) => row.phone || 'N/A',
    },
    {
      header: 'Status',
      accessorKey: 'is_active',
      cell: (row) => <StatusBadge status={row.is_active === false ? 'suspended' : 'active'} />,
    },
    {
      header: 'Joined',
      accessorKey: 'created_at',
      cell: (row) => formatDate(row.created_at),
    },
    {
      header: 'Actions',
      mobile: 'corner',
      cell: (row) => (
        <Dropdown trigger={<DropdownTrigger label={`Actions for ${row.full_name || row.email}`} />}>
          <DropdownItem icon={Pencil} label="Edit" onClick={() => handleEdit(row)} />
          {row.user_role !== ROLES.ADMIN && (
            <>
              <DropdownItem
                icon={row.is_active === false ? UserCheck : UserX}
                label={row.is_active === false ? 'Reactivate' : 'Suspend'}
                onClick={() => handleToggleActive(row)}
                disabled={isUpdating}
              />
              <DropdownDivider />
              <DropdownItem
                icon={Trash2}
                label="Delete"
                variant="error"
                onClick={() => handleDelete(row)}
                disabled={isDeleting}
              />
            </>
          )}
        </Dropdown>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Users Management"
        subtitle="Manage all user accounts"
        actions={
          <Button onClick={openCreateModal} aria-label="Create Relationship Manager">
            <span className="max-sm:hidden">Create Relationship Manager</span>
            <span className="sm:hidden">Create RM</span>
          </Button>
        }
      />

      <Card flush>
        <div className="mb-3 grid grid-cols-2 gap-2 md:flex md:gap-3 lg:mb-6">
          <SearchInput
            label="Search users"
            placeholder="Search by name or email"
            value={search}
            onChange={setSearch}
            className="max-md:col-span-2 md:w-96"
          />
          <div className="min-w-0 md:w-48">
            <Select
              aria-label="Role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={[
                { value: '', label: 'All Roles' },
                ...Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label })),
              ]}
            />
          </div>
          <div className="min-w-0 md:w-40">
            <Select
              aria-label="Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={STATUS_FILTERS}
            />
          </div>
        </div>

        <Table
          columns={columns}
          onRowClick={(row) => (pageOf(row) ? navigate(pageOf(row)) : handleEdit(row))}
          data={users}
          {...tableProps}
          pagination={tablePagination}
          onPageChange={onPageChange}
          emptyText={isFiltered ? 'No users match your search' : 'No users yet'}
          onClearFilters={isFiltered ? clearFilters : undefined}
        />
      </Card>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit User"
        isDirty={hasChanges(editForm, editFormOf(selectedUser))}
        isBusy={isUpdating}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleUpdate} disabled={isUpdating}>
              {isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Full Name"
            value={editForm.full_name || ''}
            onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
          />
          <Input
            label="Phone"
            type="tel"
            inputMode="numeric"
            maxLength={MOBILE_LENGTH}
            value={editForm.phone || ''}
            onChange={(e) => {
              setEditForm({ ...editForm, phone: toLocalMobile(e.target.value) });
              if (editErrors.phone) setEditErrors({});
            }}
            placeholder="10-digit mobile number"
            error={editErrors.phone}
          />
          <p className="text-sm text-gray-500">
            Role: <strong>{ROLE_LABELS[selectedUser?.user_role] || selectedUser?.user_role}</strong>. It is set when the
            account is created and can't be changed here.
          </p>
        </div>
      </Modal>

      {/* Create User Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        isDirty={hasChanges(createForm, initialCreateForm)}
        isBusy={isCreating}
        title="Create New Relationship Manager"
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleCreateUser} disabled={isCreating}>
              {isCreating ? 'Creating...' : (
                <>
                  <span className="max-sm:hidden">Create Relationship Manager</span>
                  <span className="sm:hidden" aria-hidden="true">Create RM</span>
                </>
              )}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Role Selection - Moved to top */}
          <Select
            label="User Role *"
            value={createForm.role}
            onChange={(e) => {
              setCreateForm({ ...createForm, role: e.target.value });
              if (formErrors.role) {
                setFormErrors({ ...formErrors, role: undefined });
              }
            }}
            options={CREATABLE_ROLES.map(role => ({
              value: role,
              label: ROLE_LABELS[role]
            }))}
            error={formErrors.role}
            help="Relationship Manager: field agents who manage salon relationships and vendor approvals."
          />

          <div className="border-t pt-4">
            <h3 className="text-sm font-medium text-gray-700 mb-3">Account Information</h3>
            
            <div className="space-y-4">
              <Input
                label="Email Address *"
                type="email"
                value={createForm.email}
                onChange={(e) => {
                  setCreateForm({ ...createForm, email: e.target.value });
                  if (formErrors.email) {
                    setFormErrors({ ...formErrors, email: undefined });
                  }
                }}
                placeholder="user@example.com"
                error={formErrors.email}
                required
                help="This will be used for login and notifications"
              />

              <div className="space-y-2">
                <div className="relative">
                  <Input
                    label="Password *"
                    type={showPassword ? "text" : "password"}
                    value={createForm.password}
                    onChange={(e) => {
                      setCreateForm({ ...createForm, password: e.target.value });
                      if (formErrors.password) {
                        setFormErrors({ ...formErrors, password: undefined });
                      }
                    }}
                    placeholder="Enter a strong password"
                    error={formErrors.password}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-1 top-7 p-2 text-gray-500 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                      </svg>
                    ) : (
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-5 h-5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                    )}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const newPassword = generateStrongPassword();
                    setCreateForm({ ...createForm, password: newPassword });
                    setShowPassword(true);
                    toast.success('New password generated!');
                  }}
                  className="min-h-9 text-sm text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                  </svg>
                  Generate New Password
                </button>
              </div>
              <p className="text-xs text-gray-500 -mt-2">
                Must contain at least 8 characters with uppercase, lowercase, and number. User can change this after first login.
              </p>
            </div>
          </div>

          <div className="border-t pt-4">
            <h3 className="text-sm font-medium text-gray-700 mb-3">Personal Information</h3>
            
            <div className="space-y-4">
              <Input
                label="Full Name *"
                value={createForm.full_name}
                onChange={(e) => {
                  setCreateForm({ ...createForm, full_name: e.target.value });
                  if (formErrors.full_name) {
                    setFormErrors({ ...formErrors, full_name: undefined });
                  }
                }}
                placeholder="Enter full name"
                error={formErrors.full_name}
                required
              />

              <Input
                label="Phone Number"
                type="tel"
                inputMode="numeric"
                maxLength={MOBILE_LENGTH}
                value={createForm.phone}
                onChange={(e) => {
                  // Keep only digits and cap at 10, so the field cannot hold a
                  // number the backend will refuse.
                  setCreateForm({ ...createForm, phone: toLocalMobile(e.target.value) });
                  if (formErrors.phone) {
                    setFormErrors({ ...formErrors, phone: undefined });
                  }
                }}
                placeholder="10-digit mobile number (optional)"
                error={formErrors.phone}
                help="Optional, but recommended for better communication. 10 digits, no country code."
              />

              <Input
                label="Age *"
                type="number"
                value={createForm.age}
                onChange={(e) => {
                  setCreateForm({ ...createForm, age: e.target.value });
                  if (formErrors.age) {
                    setFormErrors({ ...formErrors, age: undefined });
                  }
                }}
                placeholder="Enter age"
                error={formErrors.age}
                min="18"
                max="100"
                required
                help="Must be at least 18 years old"
              />

              <Select
                label="Gender *"
                value={createForm.gender}
                onChange={(e) => {
                  setCreateForm({ ...createForm, gender: e.target.value });
                  if (formErrors.gender) {
                    setFormErrors({ ...formErrors, gender: undefined });
                  }
                }}
                options={[
                  { value: '', label: 'Select gender' },
                  { value: 'male', label: 'Male' },
                  { value: 'female', label: 'Female' },
                  { value: 'other', label: 'Other' }
                ]}
                error={formErrors.gender}
                required
              />
            </div>
          </div>

          <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
            <p className="text-sm text-blue-800">
              <strong>Note:</strong> Only Relationship Managers can be created through this interface. Customer accounts are created when users sign up through the mobile app. Admin accounts cannot be created for security reasons.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
};
