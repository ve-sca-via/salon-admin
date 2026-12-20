import { useState } from 'react';
import { Scissors } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  useGetAllServiceCategoriesQuery,
  useCreateServiceCategoryMutation,
  useUpdateServiceCategoryMutation,
  useToggleServiceCategoryStatusMutation,
  useDeleteServiceCategoryMutation,
  useGetSubcategoriesByCategoryQuery,
  useCreateSubcategoryMutation,
  useUpdateSubcategoryMutation,
  useToggleSubcategoryStatusMutation,
  useDeleteSubcategoryMutation,
  useGetAllSubcategoriesQuery,
} from '../services/api/serviceCategoryApi';
import { Badge, StatusBadge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Dropdown, DropdownItem, DropdownDivider, DropdownTrigger } from '../components/common/Dropdown';
import { PageHeader } from '../components/common/PageHeader';
import { Table } from '../components/common/Table';
import { CategoryDialog } from '../components/services/CategoryDialog';
import { useConfirm } from '../hooks/useConfirm';
import { usePagination } from '../hooks/usePagination';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { listState } from '../utils/listState';
import { buildEstimatedPagination } from '../utils/pagination';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const CategoryIcon = ({ item }) => (
  <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded bg-gray-100 text-gray-400">
    {item.icon_url ? (
      <img src={item.icon_url} alt="" className="h-full w-full object-cover" />
    ) : (
      <Scissors className="h-5 w-5" aria-hidden />
    )}
  </div>
);

/**
 * Confirmations and result messages shared by both levels.
 *   save    create or update; asks first when saving switches the item off
 *   toggle  activate / deactivate
 *   remove  delete
 */
const useItemActions = ({ noun, setActive, remove, deleteDetails }) => {
  const confirm = useConfirm();

  // Checked in the backend: an inactive category only leaves the list salons
  // pick from when adding a service.
  const confirmDeactivate = (item) =>
    confirm({
      title: `Deactivate ${item.name}?`,
      message: `Salons will no longer be able to pick this ${noun} when they add a service. You can activate it again at any time.`,
      details: ['Services that already use it keep working.'],
      confirmLabel: `Deactivate ${noun}`,
      tone: 'danger',
    });

  return {
    confirmDeactivate,
    handleToggle: async (item) => {
      if (item.is_active && !(await confirmDeactivate(item))) return;
      try {
        await setActive(item, !item.is_active).unwrap();
        toast.success(`${item.name} ${item.is_active ? 'deactivated' : 'activated'}`);
      } catch (error) {
        toast.error(getApiErrorMessage(error, `Failed to update the ${noun}`));
      }
    },
    handleDelete: async (item) => {
      const confirmed = await confirm({
        title: `Delete ${item.name}?`,
        message: `This permanently deletes the ${noun} ${item.name}. It cannot be undone.`,
        details: [...deleteDetails(item), `It is refused while any salon service uses this ${noun}.`],
        confirmLabel: `Delete ${noun}`,
        tone: 'danger',
      });
      if (!confirmed) return;
      try {
        await remove(item.id).unwrap();
        toast.success(`${item.name} deleted`);
      } catch (error) {
        toast.error(getApiErrorMessage(error, `Failed to delete the ${noun}`), { autoClose: 8000 });
      }
    },
  };
};

const ItemMenu = ({ item, onToggle, onDelete, isBusy }) => (
  <Dropdown trigger={<DropdownTrigger label={`Actions for ${item.name}`} />}>
    <DropdownItem
      label={item.is_active ? 'Deactivate' : 'Activate'}
      onClick={() => onToggle(item)}
      disabled={isBusy}
    />
    <DropdownDivider />
    <DropdownItem label="Delete" variant="error" onClick={() => onDelete(item)} disabled={isBusy} />
  </Dropdown>
);

const SubcategoryPanel = ({ category, onClose }) => {
  const { data, tableProps } = listState(useGetSubcategoriesByCategoryQuery({ categoryId: category.id }));
  const [createSubcategory] = useCreateSubcategoryMutation();
  const [updateSubcategory] = useUpdateSubcategoryMutation();
  const [toggleStatus, { isLoading: isToggling }] = useToggleSubcategoryStatusMutation();
  const [deleteSubcategory, { isLoading: isDeleting }] = useDeleteSubcategoryMutation();
  const [dialog, setDialog] = useState(null); // { item } while the form is open

  const subcategories = data?.data || [];

  const { confirmDeactivate, handleToggle, handleDelete } = useItemActions({
    noun: 'subcategory',
    setActive: (item, is_active) => toggleStatus({ subcategoryId: item.id, is_active }),
    remove: deleteSubcategory,
    deleteDetails: (item) =>
      item.sub_subcategory_count > 0
        ? [`Its ${plural(item.sub_subcategory_count, 'sub-type is', 'sub-types are')} deleted too.`]
        : [],
  });

  const handleSave = async (form) => {
    const { item } = dialog;
    if (!item) {
      await createSubcategory({ categoryId: category.id, data: form }).unwrap();
      toast.success('Subcategory created');
      return true;
    }
    if (item.is_active && !form.is_active && !(await confirmDeactivate(item))) return false;
    await updateSubcategory({ subcategoryId: item.id, data: form }).unwrap();
    toast.success('Subcategory updated');
    return true;
  };

  const columns = [
    { header: 'Icon', mobile: 'thumb', cell: (row) => <CategoryIcon item={row} /> },
    {
      header: 'Subcategory Name',
      mobile: 'title',
      wrap: true,
      cell: (row) => (
        <div>
          <div className="font-medium text-gray-900">{row.name}</div>
          {row.description && (
            <div className="text-sm text-gray-500 mt-1 line-clamp-2">{row.description}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Sub-types',
      cell: (row) =>
        row.sub_subcategory_count > 0 ? (
          <Badge variant="info">{plural(row.sub_subcategory_count, 'sub-type', 'sub-types')}</Badge>
        ) : (
          <span className="text-gray-500">None</span>
        ),
    },
    { header: 'Order', mobile: 'hidden', cell: (row) => row.display_order },
    { header: 'Status', cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} /> },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setDialog({ item: row })}>
            Edit
          </Button>
          <ItemMenu item={row} onToggle={handleToggle} onDelete={handleDelete} isBusy={isToggling || isDeleting} />
        </div>
      ),
    },
  ];

  return (
    <div className="p-3 lg:px-6 lg:py-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 wrap-anywhere">
          <h3 className="text-base font-semibold text-gray-800">
            Subcategories under &quot;{category.name}&quot;
          </h3>
          {data && (
            <p className="text-sm text-gray-500">{plural(subcategories.length, 'subcategory', 'subcategories')}</p>
          )}
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setDialog({ item: null })}>+ Add Subcategory</Button>
          <Button size="sm" variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>

      <Table
        {...tableProps}
        columns={columns}
        data={subcategories}
        emptyText={'No subcategories yet. Use "+ Add Subcategory" to create one.'}
      />

      {dialog && (
        <CategoryDialog
          title={dialog.item ? `Edit ${dialog.item.name}` : `New subcategory under "${category.name}"`}
          item={dialog.item}
          noun="subcategory"
          namePlaceholder="e.g., Haircut, Hair Color, Hair Treatment"
          onSave={handleSave}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};

export const Services = () => {
  const { currentPage, onPageChange, offset, pageSize } = usePagination();
  const { data: categoriesData, tableProps } = listState(
    useGetAllServiceCategoriesQuery({ limit: pageSize, offset })
  );
  const { data: allSubcategoriesData } = useGetAllSubcategoriesQuery({});
  const [createCategory] = useCreateServiceCategoryMutation();
  const [updateCategory] = useUpdateServiceCategoryMutation();
  const [toggleStatus, { isLoading: isToggling }] = useToggleServiceCategoryStatusMutation();
  const [deleteCategory, { isLoading: isDeleting }] = useDeleteServiceCategoryMutation();

  const categories = categoriesData?.data || [];
  const [dialog, setDialog] = useState(null); // { item } while the form is open
  const [expandedId, setExpandedId] = useState(null);

  const subcategoryCount = (category) =>
    allSubcategoriesData?.data?.filter((sub) => sub.parent_category_id === category.id).length || 0;

  const { confirmDeactivate, handleToggle, handleDelete } = useItemActions({
    noun: 'category',
    setActive: (item, is_active) => toggleStatus({ categoryId: item.id, is_active }),
    remove: deleteCategory,
    deleteDetails: (item) => {
      const count = subcategoryCount(item);
      return count > 0 ? [`Its ${plural(count, 'subcategory is', 'subcategories are')} deleted too.`] : [];
    },
  });

  const handleSave = async (form) => {
    const { item } = dialog;
    if (!item) {
      await createCategory(form).unwrap();
      toast.success('Category created');
      return true;
    }
    if (item.is_active && !form.is_active && !(await confirmDeactivate(item))) return false;
    await updateCategory({ categoryId: item.id, data: form }).unwrap();
    toast.success('Category updated');
    return true;
  };

  const columns = [
    { header: 'Icon', mobile: 'thumb', cell: (row) => <CategoryIcon item={row} /> },
    {
      header: 'Category Name',
      mobile: 'title',
      wrap: true,
      cell: (row) => {
        const count = subcategoryCount(row);
        return (
          <div>
            <div className="flex flex-wrap items-center gap-x-2 font-medium text-gray-900">
              {row.name}
              {count > 0 && <Badge variant="info" size="sm">{plural(count, 'subcategory', 'subcategories')}</Badge>}
            </div>
            {row.description && (
              <div className="text-sm text-gray-500 mt-1 line-clamp-2">{row.description}</div>
            )}
          </div>
        );
      },
    },
    { header: 'Display Order', cell: (row) => row.display_order },
    { header: 'Status', cell: (row) => <StatusBadge status={row.is_active ? 'active' : 'inactive'} /> },
    {
      header: 'Actions',
      mobile: 'actions',
      cell: (row) => (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            aria-expanded={expandedId === row.id}
            onClick={() => setExpandedId(expandedId === row.id ? null : row.id)}
          >
            {expandedId === row.id ? '▲ Subcategories' : '▼ Subcategories'}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setDialog({ item: row })}>
            Edit
          </Button>
          <ItemMenu item={row} onToggle={handleToggle} onDelete={handleDelete} isBusy={isToggling || isDeleting} />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Service Categories"
        subtitle="Manage service categories and their subcategories for all salons"
        actions={<Button onClick={() => setDialog({ item: null })}>+ Add Category</Button>}
      />

      <Card flush>
        <Table
          {...tableProps}
          columns={columns}
          data={categories}
          emptyText={'No categories yet. Use "+ Add Category" to create the first one.'}
          pagination={buildEstimatedPagination(currentPage, categories, pageSize)}
          onPageChange={onPageChange}
          renderExpanded={(category) =>
            expandedId === category.id && (
              <SubcategoryPanel category={category} onClose={() => setExpandedId(null)} />
            )
          }
        />
      </Card>

      {dialog && (
        <CategoryDialog
          title={dialog.item ? `Edit ${dialog.item.name}` : 'New service category'}
          item={dialog.item}
          noun="category"
          namePlaceholder="e.g., Hair, Skin, Nails, Bridal"
          onSave={handleSave}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};
