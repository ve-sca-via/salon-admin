import { useState } from 'react';
import { toast } from 'react-toastify';
import { ArrowRightLeft } from 'lucide-react';
import { Card, StatStrip } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Table } from '../components/common/Table';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import {
  useGetAllRMsQuery,
  useReassignRMSalonsMutation,
  useUpdateRMProfileMutation,
} from '../services/api/userApi';
import { usePagination } from '../hooks/usePagination';
import { buildEstimatedPagination, buildTablePagination } from '../utils/pagination';
import { format } from 'date-fns';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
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
  // RTK Query hooks
  const { currentPage, onPageChange, offset, pageSize } = usePagination();
  const confirm = useConfirm();
  const { data: rmsData, tableProps } = listState(useGetAllRMsQuery({ limit: pageSize, offset }));
  const [updateRMProfile, { isLoading: isUpdating }] = useUpdateRMProfileMutation();
  const [reassignRMSalons, { isLoading: isReassigning }] = useReassignRMSalonsMutation();
  // Every RM, not just this page: for the tiles, the page count and the "move salons to" picker.
  const { data: allRmsData, isLoading: isLoadingAll } = useGetAllRMsQuery({ limit: 500, offset: 0 });

  const rms = rmsData?.data || rmsData || [];
  const allRms = allRmsData?.data || allRmsData || [];
  const tablePagination = allRmsData
    ? buildTablePagination(currentPage, allRms.length, pageSize)
    : buildEstimatedPagination(currentPage, rms, pageSize);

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
      cell: (row) => row.profiles?.created_at ? format(new Date(row.profiles.created_at), 'MMM dd, yyyy') : 'N/A',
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
  const tile = (value) => (allRmsData ? value : '—');

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Relationship Managers"
        subtitle="Monitor RM performance, scores, and salon submissions"
      />

      <StatStrip
        isLoading={isLoadingAll}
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
        <div className="lg:p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4 max-lg:hidden">All Relationship Managers</h2>
          <Table
            {...tableProps}
            columns={columns}
            data={rms}
            pagination={tablePagination}
            onPageChange={onPageChange}
            emptyText="No relationship managers yet"
          />
        </div>
      </Card>

      {/* Detail Modal */}
      <Modal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        title="RM Details & Performance"
      >
        {selectedRM && (
          <div className="space-y-4 lg:space-y-6">
            {/* Basic Info */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Basic Information</h3>
              <div className="info-grid bg-gray-50 p-3 sm:p-4 rounded-lg">
                <div>
                  <p className="text-sm text-gray-600">Full Name</p>
                  <p className="font-medium">{selectedRM.profiles?.full_name || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Email</p>
                  <p className="font-medium">{selectedRM.profiles?.email || 'N/A'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Phone</p>
                  <p className="font-medium">{selectedRM.profiles?.phone || 'Not provided'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Employee ID</p>
                  <p className="font-medium text-blue-600">{selectedRM.employee_id || 'Not assigned'}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Joining Date</p>
                  <p className="font-medium">
                    {selectedRM.joining_date ? format(new Date(selectedRM.joining_date), 'PPP') : 'Not set'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Assigned Territories</p>
                  <p className="font-medium">
                    {Array.isArray(selectedRM.assigned_territories) &&
                    selectedRM.assigned_territories.length > 0
                      ? selectedRM.assigned_territories.join(', ')
                      : 'None assigned'}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-gray-600">Manager Notes</p>
                  <p className="font-medium whitespace-pre-wrap">
                    {selectedRM.manager_notes || '—'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Account Created</p>
                  <p className="font-medium">
                    {selectedRM.profiles?.created_at ? format(new Date(selectedRM.profiles.created_at), 'PPP') : 'N/A'}
                  </p>
                </div>
              </div>
            </div>

            {/* Score Information */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Score Details</h3>
              <div className="bg-blue-50 p-3 sm:p-6 rounded-lg text-center">
                <div className="text-3xl sm:text-5xl font-bold text-blue-600 sm:mb-2">
                  {selectedRM.performance_score || 0}
                </div>
                <div className="text-sm text-gray-600">Current Score Points</div>
              </div>
            </div>

            {/* Performance Metrics */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Performance Metrics</h3>
              <div className="grid grid-cols-3 gap-2 sm:gap-4">
                <div className="bg-gray-50 p-2 sm:p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-gray-900">{selectedRM.total_salons_added || 0}</div>
                  <div className="text-xs sm:text-sm text-gray-600 mt-1">Submissions</div>
                </div>
                <div className="bg-green-50 p-2 sm:p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-green-600">{selectedRM.total_approved_salons || 0}</div>
                  <div className="text-xs sm:text-sm text-gray-600 mt-1">Approved</div>
                </div>
                <div className="bg-yellow-50 p-2 sm:p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-yellow-600">{selectedRM.pending_requests_count || 0}</div>
                  <div className="text-xs sm:text-sm text-gray-600 mt-1">Pending Review</div>
                </div>
              </div>
            </div>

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
                          {entry.created_at ? format(new Date(entry.created_at), 'PPp') : 'N/A'}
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

            <div className="form-actions pt-4 border-t">
              <Button onClick={() => setIsDetailModalOpen(false)}>Close</Button>
            </div>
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
      >
        {selectedRM && (
          <form onSubmit={handleEditSubmit} className="space-y-4 lg:space-y-6">
            {/* Basic Information */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">Basic Information</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editFormData.full_name}
                    onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Employee ID
                    <span className="ml-2 text-xs text-gray-500">(Auto-generated)</span>
                  </label>
                  <input
                    type="text"
                    value={editFormData.employee_id || 'Not assigned yet'}
                    disabled
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    🔒 This field is automatically generated and cannot be edited
                  </p>
                </div>
              </div>
            </div>

            {/* RM-Specific Fields */}
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-gray-900 mb-2 sm:mb-3">RM-Specific Details</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Assigned Territories
                  </label>
                  <input
                    type="text"
                    value={editFormData.assigned_territories}
                    onChange={(e) => setEditFormData({ ...editFormData, assigned_territories: e.target.value })}
                    placeholder="Mumbai, Pune, Delhi (comma-separated)"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Enter cities/regions separated by commas
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Joining Date
                    <span className="ml-2 text-xs text-gray-500">(Auto-set on creation)</span>
                  </label>
                  <input
                    type="date"
                    value={editFormData.joining_date}
                    disabled
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    🔒 This field is set automatically when the RM is created
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Manager Notes
                  </label>
                  <textarea
                    value={editFormData.manager_notes}
                    onChange={(e) => setEditFormData({ ...editFormData, manager_notes: e.target.value })}
                    rows="4"
                    placeholder="Add notes about this RM's performance, behavior, or other important information..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                </div>
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="is_active"
                    checked={editFormData.is_active}
                    onChange={(e) => setEditFormData({ ...editFormData, is_active: e.target.checked })}
                    className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <label htmlFor="is_active" className="ml-2 text-sm font-medium text-gray-700">
                    Active Status
                  </label>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="form-actions pt-4 border-t">
              <ModalCloseButton variant="ghost" />
              <Button
                type="submit"
                variant="primary"
                disabled={isUpdating}
              >
                {isUpdating ? 'Updating...' : 'Update Profile'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Move salons modal */}
      <Modal
        isOpen={isReassignModalOpen}
        onClose={() => setIsReassignModalOpen(false)}
        title="Move salons to another RM"
        isBusy={isReassigning}
      >
        {selectedRM && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              Every salon assigned to <strong>{selectedRM.profiles?.full_name || 'this RM'}</strong> moves
              to the RM you choose. Their submitted requests and points stay with them.
            </p>
            <div>
              <label htmlFor="reassign-target" className="block text-sm font-medium text-gray-700 mb-1">
                New RM
              </label>
              <select
                id="reassign-target"
                value={reassignTargetId}
                onChange={(e) => setReassignTargetId(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Choose an active RM</option>
                {reassignTargets.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.profiles?.full_name || rm.employee_id || rm.id}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-actions pt-4 border-t">
              <ModalCloseButton variant="ghost" />
              <Button
                type="button"
                variant="primary"
                onClick={handleReassign}
                disabled={isReassigning || !reassignTargetId}
              >
                {isReassigning ? 'Moving...' : 'Move salons'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RMManagement;
