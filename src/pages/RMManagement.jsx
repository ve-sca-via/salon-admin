import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { ArrowRightLeft } from 'lucide-react';
import { Card, StatStrip } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { DetailList, DetailSection, EmailLink, PhoneLink } from '../components/common/DetailList';
import { Input, Select, Textarea } from '../components/common/FormElements';
import { SearchInput } from '../components/common/SearchInput';
import { Table } from '../components/common/Table';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import {
  useGetAllRMsQuery,
  useReassignRMSalonsMutation,
  useUpdateRMProfileMutation,
} from '../services/api/userApi';
import { usePagination } from '../hooks/usePagination';
import { buildTablePagination, paginateClient } from '../utils/pagination';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDate, formatDateTime } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';
import { listState } from '../utils/listState';
import { suspendMessage } from '../utils/suspendMessage';
import { useConfirm } from '../hooks/useConfirm';

function formatDateForInput(dateValue) {
  if (!dateValue) return '';
  const str = String(dateValue);
  return str.includes('T') ? str.split('T')[0] : str.slice(0, 10);
}

const isRmActive = (rm) => rm.profiles?.is_active ?? rm.is_active ?? true;

const matchesSearch = (rm, search) => {
  const text = search.toLowerCase();
  const { full_name, email, phone } = rm.profiles || {};
  const digits = text.replace(/[\s-]/g, '');
  return (
    [full_name, email, rm.employee_id].some((value) => value?.toLowerCase().includes(text)) ||
    Boolean(phone?.includes(digits))
  );
};

const editFormOf = (rm) => ({
  full_name: rm?.profiles?.full_name || rm?.full_name || '',
  email: rm?.profiles?.email || rm?.email || '',
  employee_id: rm?.employee_id || '',
  assigned_territories: Array.isArray(rm?.assigned_territories)
    ? rm.assigned_territories.join(', ')
    : (rm?.assigned_territories || ''),
  joining_date: formatDateForInput(rm?.joining_date),
  manager_notes: rm?.manager_notes || '',
  is_active: rm ? isRmActive(rm) : true,
});

export const RMManagement = () => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const [search, setSearch] = useState('');
  const { currentPage, onPageChange, pageSize } = usePagination(search);
  // Every RM at once: the list endpoint has no search, and the figures and the
  // "move salons to" picker need all of them anyway.
  const { data: rmsData, tableProps } = listState(useGetAllRMsQuery({ limit: 500, offset: 0 }));
  const [updateRMProfile, { isLoading: isUpdating }] = useUpdateRMProfileMutation();
  const [reassignRMSalons, { isLoading: isReassigning }] = useReassignRMSalonsMutation();

  const allRms = rmsData?.data || rmsData || [];
  const matchingRms = allRms.filter((rm) => matchesSearch(rm, search));
  const rms = paginateClient(matchingRms, currentPage, pageSize);
  const tablePagination = buildTablePagination(currentPage, matchingRms.length, pageSize);

  const [selectedRM, setSelectedRM] = useState(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [reassignTargetId, setReassignTargetId] = useState('');
  const [editFormData, setEditFormData] = useState(editFormOf(null));

  const openDetailModal = (rm) => {
    setSelectedRM(rm);
    setIsDetailModalOpen(true);
  };

  const openEditModal = (rm) => {
    setSelectedRM(rm);
    setEditFormData(editFormOf(rm));
    setIsEditModalOpen(true);
  };

  const reassignTargets = selectedRM
    ? allRms.filter((rm) => rm.id !== selectedRM.id && isRmActive(rm))
    : [];

  const openReassignModal = (rm) => {
    setSelectedRM(rm);
    setReassignTargetId('');
    setIsReassignModalOpen(true);
  };

  // Audit F-24: a departed RM's salons need a new owner. Only the salons
  // move; the RM's requests and points stay with them.
  const handleReassign = async () => {
    if (!reassignTargetId) {
      toast.error('Choose the RM who takes over the salons');
      return;
    }
    const nameOf = (rm) => rm?.profiles?.full_name || 'this RM';
    const from = nameOf(selectedRM);
    const to = nameOf(reassignTargets.find((rm) => rm.id === reassignTargetId));
    // No salon count: the RM's figures count submissions, not salons assigned now.
    const confirmed = await confirm({
      title: `Move salons to ${to}?`,
      message: `Move all salons from ${from} to ${to}?`,
      confirmLabel: 'Move salons',
    });
    if (!confirmed) return;
    try {
      const result = await reassignRMSalons({
        rmId: selectedRM.id,
        toRmId: reassignTargetId,
      }).unwrap();
      const moved = result?.salons_moved ?? 0;
      toast.success(
        moved === 0
          ? `${selectedRM.profiles?.full_name || 'This RM'} has no salons to move`
          : `Moved ${moved} salon${moved === 1 ? '' : 's'}`
      );
      setIsReassignModalOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to move salons'));
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();

    if (isRmActive(selectedRM) && !editFormData.is_active) {
      const name = editFormData.full_name.trim() || 'this RM';
      const confirmed = await confirm({
        title: `Deactivate ${name}?`,
        message: suspendMessage(name),
        details: ['Their salons stay assigned to them. Use "Move salons" to hand them to another RM.'],
        confirmLabel: 'Deactivate RM',
        tone: 'danger',
      });
      if (!confirmed) return;
    }

    try {
      const updateData = {
        full_name: editFormData.full_name.trim(),
        email: editFormData.email.trim(),
        assigned_territories: editFormData.assigned_territories
          ? editFormData.assigned_territories.split(',').map((t) => t.trim()).filter(Boolean)
          : [],
        manager_notes: editFormData.manager_notes.trim() || null,
        is_active: editFormData.is_active,
      };

      await updateRMProfile({
        rmId: selectedRM.id,
        data: updateData,
      }).unwrap();

      toast.success('RM profile updated successfully!');
      setIsEditModalOpen(false);
      setSelectedRM(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update RM profile'));
    }
  };

  const columns = [
    {
      header: 'RM',
      mobile: 'title',
      accessorKey: 'full_name',
      maxWidth: 'clamp(9rem, 16vw, 22rem)',
      title: (row) => [row.profiles?.full_name, row.profiles?.email, row.profiles?.phone].filter(Boolean).join(', '),
      cell: (row) => (
        <div>
          <div className="font-medium text-gray-900">{row.profiles?.full_name || 'N/A'}</div>
          <div className="text-sm text-gray-500">{row.profiles?.email || 'N/A'}</div>
          <div className="text-sm text-gray-500">{row.profiles?.phone || 'No phone'}</div>
        </div>
      ),
    },
    {
      header: 'Score',
      accessorKey: 'performance_score',
      cell: (row) => (
        <span className="text-lg font-bold text-blue-600">
          {row.performance_score || 0} <span className="text-sm font-normal text-gray-500">points</span>
        </span>
      ),
    },
    {
      header: 'Salons',
      accessorKey: 'id',
      cell: (row) => (
        <div>
          <div>
            <span className="font-semibold text-green-700">{row.total_approved_salons || 0}</span>
            {' of '}
            <span className="font-semibold">{row.total_salons_added || 0}</span> approved
          </div>
          <div className="text-gray-500">{row.pending_requests_count || 0} pending</div>
        </div>
      ),
    },
    {
      header: 'Joined',
      mobile: 'hidden',
      accessorKey: 'created_at',
      cell: (row) => formatDate(row.profiles?.created_at),
    },
    {
      header: 'Actions',
      mobile: 'actions',
      accessorKey: 'id',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => openDetailModal(row)}
          >
            View
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => openEditModal(row)}
          >
            Edit
          </Button>
          <Dropdown trigger={<DropdownTrigger label={`Actions for ${row.profiles?.full_name || 'this RM'}`} />}>
            <DropdownItem icon={ArrowRightLeft} label="Move salons" onClick={() => openReassignModal(row)} />
          </Dropdown>
        </div>
      ),
    },
  ];

  const totalScore = allRms.reduce((sum, rm) => sum + (rm.performance_score || 0), 0);
  const topRM = allRms.reduce(
    (max, rm) => (!max || (rm.performance_score || 0) > (max.performance_score || 0) ? rm : max),
    null
  );
  const tile = (value) => (rmsData ? value : '—');

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Relationship Managers"
        subtitle="Monitor RM performance, scores, and salon submissions"
        actions={<Button onClick={() => navigate('/users?create=rm')}>Create RM</Button>}
      />

      <StatStrip
        isLoading={tableProps.isLoading}
        items={[
          { label: 'Total RMs', value: tile(allRms.length) },
          { label: 'Total score', value: tile(totalScore), className: 'text-green-600' },
          { label: 'Average score', value: tile(allRms.length ? (totalScore / allRms.length).toFixed(1) : 0), className: 'text-purple-600' },
          {
            label: topRM ? `Top: ${topRM.profiles?.full_name || 'Unnamed'}` : 'Top score',
            value: tile(topRM?.performance_score || 0),
            className: 'text-blue-600',
          },
        ]}
      />

      {/* RMs Table */}
      <Card flush>
        <SearchInput
          label="Search relationship managers"
          placeholder="Name, email, phone or employee ID"
          value={search}
          onChange={setSearch}
          className="mb-3 md:w-96 lg:mb-6"
        />
        <Table
          {...tableProps}
          columns={columns}
          data={rms}
          pagination={tablePagination}
          onPageChange={onPageChange}
          emptyText={search ? 'No relationship managers match your search' : 'No relationship managers yet'}
          onClearFilters={search ? () => setSearch('') : undefined}
        />
      </Card>

      {/* Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="RM Details & Performance"
        footer={
          <div className="form-actions">
            <ModalCloseButton>Close</ModalCloseButton>
          </div>
        }
      >
        {selectedRM && (
          <div className="space-y-4 lg:space-y-6">
            <DetailSection title="Basic information">
              <DetailList
                rows={[
                  ['Full name', selectedRM.profiles?.full_name],
                  ['Employee ID', selectedRM.employee_id || 'Not assigned'],
                  ['Email', selectedRM.profiles?.email && <EmailLink email={selectedRM.profiles.email} />],
                  ['Phone', selectedRM.profiles?.phone && <PhoneLink phone={selectedRM.profiles.phone} />],
                  ['Joining date', formatDate(formatDateForInput(selectedRM.joining_date))],
                  ['Account created', formatDate(selectedRM.profiles?.created_at)],
                  ['Assigned territories', selectedRM.assigned_territories?.length ? [].concat(selectedRM.assigned_territories).join(', ') : 'None assigned', { wide: true }],
                  ['Manager notes', selectedRM.manager_notes, { wide: true }],
                ]}
              />
            </DetailSection>

            <DetailSection title="Performance">
              <DetailList
                rows={[
                  ['Score', `${selectedRM.performance_score || 0} points`],
                  ['Submissions', selectedRM.total_salons_added || 0],
                  ['Approved', selectedRM.total_approved_salons || 0],
                  ['Pending review', selectedRM.pending_requests_count || 0],
                ]}
              />
            </DetailSection>

            {/* Score History Preview */}
            {selectedRM.score_history && selectedRM.score_history.length > 0 && (
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Recent Score Activity</h3>
                <div className="space-y-2 sm:max-h-64 sm:overflow-y-auto">
                  {selectedRM.score_history.slice(0, 10).map((entry, idx) => (
                    <div key={idx} className="flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-lg">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{entry.reason}</p>
                        <p className="text-xs text-gray-500">
                          {formatDateTime(entry.created_at)}
                        </p>
                      </div>
                      <div className={`text-lg font-bold ${entry.points_change > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {entry.points_change > 0 ? '+' : ''}{entry.points_change}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit RM Profile"
        isDirty={hasChanges(editFormData, editFormOf(selectedRM))}
        isBusy={isUpdating}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button type="submit" form="rm-form" disabled={isUpdating}>
              {isUpdating ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        }
      >
        {selectedRM && (
          <form id="rm-form" onSubmit={handleEditSubmit} className="space-y-4">
            <DetailList
              rows={[
                ['Employee ID', selectedRM.employee_id || 'Not assigned yet'],
                ['Joining date', formatDate(formatDateForInput(selectedRM.joining_date))],
              ]}
            />
            <Input
              label="Full Name *"
              required
              value={editFormData.full_name}
              onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
            />
            <Input
              label="Email *"
              type="email"
              required
              value={editFormData.email}
              onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
            />
            <Input
              label="Assigned Territories"
              value={editFormData.assigned_territories}
              onChange={(e) => setEditFormData({ ...editFormData, assigned_territories: e.target.value })}
              placeholder="Mumbai, Pune, Delhi"
              help="Cities or regions, separated by commas"
            />
            <Textarea
              label="Manager Notes"
              rows={4}
              value={editFormData.manager_notes}
              onChange={(e) => setEditFormData({ ...editFormData, manager_notes: e.target.value })}
              placeholder="Notes about this RM's performance or anything else worth recording"
            />
            <label className="flex min-h-9 items-center gap-2 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={editFormData.is_active}
                onChange={(e) => setEditFormData({ ...editFormData, is_active: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300"
              />
              Active (can sign in)
            </label>
          </form>
        )}
      </Modal>

      {/* Move salons modal */}
      <Modal
        isOpen={isReassignModalOpen}
        onClose={() => setIsReassignModalOpen(false)}
        title="Move salons to another RM"
        isBusy={isReassigning}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button onClick={handleReassign} disabled={isReassigning || !reassignTargetId}>
              {isReassigning ? 'Moving...' : 'Move salons'}
            </Button>
          </div>
        }
      >
        {selectedRM && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Every salon assigned to <strong>{selectedRM.profiles?.full_name || 'this RM'}</strong> moves
              to the RM you choose. Their submitted requests and points stay with them.
            </p>
            <Select
              label="New RM"
              value={reassignTargetId}
              onChange={(e) => setReassignTargetId(e.target.value)}
              options={[
                { value: '', label: 'Choose an active RM' },
                ...reassignTargets.map((rm) => ({
                  value: rm.id,
                  label: rm.profiles?.full_name || rm.employee_id || rm.id,
                })),
              ]}
            />
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RMManagement;
