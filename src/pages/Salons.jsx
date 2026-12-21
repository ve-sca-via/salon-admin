import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUrlFilters } from '../hooks/useUrlFilters';
import { usePagination } from '../hooks/usePagination';
import { paginateClient, buildTablePagination } from '../utils/pagination';
import { useGetSalonDirectoryQuery } from '../services/api/salonApi';
import { Table } from '../components/common/Table';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Badge, StatusBadge } from '../components/common/Badge';
import { FilterChips } from '../components/common/FilterChips';
import { SearchInput } from '../components/common/SearchInput';
import { SalonActionsMenu } from '../components/salons/SalonActionsMenu';
import { isBuyer, useSalonActions } from '../components/salons/useSalonActions';
import { listState } from '../utils/listState';
import { displayEmail } from '../utils/displayEmail';

const NAME_WIDTH = 'clamp(9rem, 16vw, 22rem)';

const ownerName = (salon) => salon.owner_name || salon.profiles?.full_name;
const rmName = (salon) => salon.rm_profiles?.profiles?.full_name;

const FILTERS = { tab: (value) => ['needs_verification', 'needs_payment', 'inactive'].includes(value) };

const Salons = () => {
  // State
  const [{ tab }, setFilters] = useUrlFilters(FILTERS);
  const activeTab = tab || 'all';
  const setActiveTab = (id) => setFilters({ tab: id === 'all' ? '' : id });
  const [searchQuery, setSearchQuery] = useState('');
  const { currentPage, onPageChange, pageSize } = usePagination(activeTab, searchQuery);
  const navigate = useNavigate();
  const actions = useSalonActions();
  const { data: salonsData, tableProps } = listState(useGetSalonDirectoryQuery());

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
        salon.city?.toLowerCase().includes(query) ||
        rmName(salon)?.toLowerCase().includes(query)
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

  // Counts for the filter chips; left out until the list is known.
  const stats = useMemo(() => {
    if (!salonsData?.data) return {};

    const salons = salonsData.data;
    
    return {
      total: salons.length,
      inactive: salons.filter(s => !s.is_active).length,
      needsVerification: salons.filter(s => !s.is_verified).length,
      needsPayment: salons.filter(s => !s.registration_fee_paid).length,
    };
  }, [salonsData]);

  // Table columns - BUSINESS-FOCUSED, NOT DEV-FOCUSED
  const columns = [
    {
      header: 'Salon',
      mobile: 'title',
      accessor: 'business_name',
      maxWidth: NAME_WIDTH,
      title: (salon) => [salon.business_name, salon.city, salon.state, rmName(salon) && `RM ${rmName(salon)}`].filter(Boolean).join(', '),
      cell: (salon) => (
        <div>
          <Link
            to={`/salons/${salon.id}`}
            className="block max-w-full font-semibold text-gray-900 hover:text-blue-600 hover:underline max-lg:min-h-8 lg:truncate"
          >
            {salon.business_name}
          </Link>
          <div className="text-sm text-gray-500">
            {salon.city}, {salon.state}
          </div>
          {salon.assigned_rm && rmName(salon) && (
            <div className="text-sm text-gray-500 lg:truncate">
              RM{' '}
              <Link to={`/rm-management/${salon.assigned_rm}`} className="font-medium text-amber-700 hover:underline">
                {rmName(salon)}
              </Link>
            </div>
          )}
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
        <Button size="sm" variant="outline" onClick={() => navigate(`/salons/${salon.id}`)}>
          View
        </Button>
        <SalonActionsMenu salon={salon} actions={actions} />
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
    { value: 'inactive', label: 'Inactive', count: stats.inactive },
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
            placeholder="Name, phone, city or RM"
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

    </div>
  );
};

export default Salons;
