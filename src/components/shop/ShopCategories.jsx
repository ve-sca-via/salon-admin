import { useState } from 'react';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  useGetShopCategoriesQuery,
  useCreateShopCategoryMutation,
  useUpdateShopCategoryMutation,
  useReorderShopCategoriesMutation,
  useDeleteShopCategoryMutation,
  useUploadProductImageMutation,
} from '../../services/api/productApi';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Input } from '../common/FormElements';
import { Modal, ModalCloseButton } from '../common/Modal';
import { Dropdown, DropdownDivider, DropdownItem, DropdownTrigger } from '../common/Dropdown';
import { ErrorState } from '../common/ErrorState';
import { StatusBadge } from '../common/Badge';
import { SortableList } from '../common/SortableList';
import { ImageField } from './ImageField';
import { useConfirm } from '../../hooks/useConfirm';
import { usePendingImage } from '../../hooks/usePendingImage';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { hasChanges } from '../../utils/hasChanges';

const EMPTY_FORM = { name: '', image_url: '', is_active: true };
const formOf = (category) =>
  category?.id ? { name: category.name, image_url: category.image_url || '', is_active: category.is_active } : EMPTY_FORM;

const countText = (n) => `${n} product${n === 1 ? '' : 's'}`;

/** The shop's category tiles: order, image, name and whether they show. */
export const ShopCategories = () => {
  const confirm = useConfirm();
  const { data, isLoading, error, refetch } = useGetShopCategoriesQuery();
  const [createCategory, { isLoading: isCreating }] = useCreateShopCategoryMutation();
  const [updateCategory, { isLoading: isUpdating }] = useUpdateShopCategoryMutation();
  const [reorderCategories, { isLoading: isReordering }] = useReorderShopCategoriesMutation();
  const [deleteCategory] = useDeleteShopCategoryMutation();
  const [uploadImage, { isLoading: isUploading }] = useUploadProductImageMutation();
  const image = usePendingImage();

  const categories = data?.categories || [];
  const [editing, setEditing] = useState(null); // null = closed, {} = new
  const [form, setForm] = useState(EMPTY_FORM);
  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const isBusy = isCreating || isUpdating || isUploading;

  const open = (category = {}) => {
    setEditing(category);
    setForm(formOf(category));
    image.clear();
  };
  const close = () => setEditing(null);

  const confirmHide = (category) =>
    confirm({
      title: `Hide ${category.name}?`,
      message: 'Its tile leaves the shop. Its products stay on sale and can still be found by search.',
      confirmLabel: 'Hide category',
      tone: 'danger',
    });

  const handleSave = async () => {
    const name = form.name.trim();
    if (!name) {
      toast.error('A name is required');
      return;
    }
    if (editing.is_active && !form.is_active && !(await confirmHide(editing))) return;
    try {
      const imageUrl = await image.upload(uploadImage, form.image_url);
      if (editing.id) {
        // Only what changed: a rename touches every product in the category.
        const before = formOf(editing);
        const changes = {};
        if (name !== before.name) changes.name = name;
        if (form.is_active !== before.is_active) changes.is_active = form.is_active;
        if (imageUrl !== before.image_url) changes.image_url = imageUrl || null;
        if (Object.keys(changes).length) {
          await updateCategory({ categoryId: editing.id, data: changes }).unwrap();
          toast.success('Category saved');
        }
      } else {
        await createCategory({ name, is_active: form.is_active, ...(imageUrl && { image_url: imageUrl }) }).unwrap();
        toast.success('Category added');
      }
      close();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save the category'));
    }
  };

  const handleToggle = async (category) => {
    if (category.is_active && !(await confirmHide(category))) return;
    try {
      await updateCategory({ categoryId: category.id, data: { is_active: !category.is_active } }).unwrap();
      toast.success(category.is_active ? 'Category hidden' : 'Category is showing');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update the category'));
    }
  };

  const handleDelete = async (category) => {
    const ok = await confirm({
      title: `Delete ${category.name}?`,
      message: 'The category is removed for good. It has no products.',
      confirmLabel: 'Delete category',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteCategory(category.id).unwrap();
      toast.success('Category deleted');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete the category'));
    }
  };

  const handleReorder = async (next) => {
    try {
      await reorderCategories(next.map((c, i) => ({ id: c.id, sort_order: i }))).unwrap();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to reorder categories'));
    }
  };

  const renamed = editing?.id && form.name.trim() && form.name.trim() !== editing.name;

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-3 pb-3 lg:p-4">
          <p className="text-sm text-gray-500">The shop shows category tiles in this order. Drag or use the arrows to change it.</p>
          <Button variant="primary" onClick={() => open()}>+ Add Category</Button>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading categories…</div>
        ) : error && !data ? (
          <ErrorState detail={getApiErrorMessage(error)} onRetry={refetch} />
        ) : categories.length === 0 ? (
          <p className="p-10 text-center text-gray-500">No categories yet.</p>
        ) : (
          <SortableList
            items={categories}
            getKey={(c) => c.id}
            getLabel={(c) => c.name}
            onReorder={handleReorder}
            disabled={isReordering}
            renderItem={(category) => (
              <>
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-[#f6f4f1]">
                  {category.image_url && (
                    <img src={category.image_url} alt="" className="h-full w-full object-contain p-1" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-gray-900">{category.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <StatusBadge
                      status={category.is_active ? 'active' : 'inactive'}
                      label={category.is_active ? 'Showing' : 'Hidden'}
                    />
                    <span>{countText(category.product_count)}</span>
                    {!category.image_url && <span className="text-amber-700">No image</span>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1 max-sm:flex-col-reverse">
                  <Button size="sm" variant="outline" onClick={() => open(category)}>Edit</Button>
                  <Dropdown trigger={<DropdownTrigger label={`Actions for ${category.name}`} />}>
                    <DropdownItem
                      icon={category.is_active ? EyeOff : Eye}
                      label={category.is_active ? 'Hide' : 'Show'}
                      onClick={() => handleToggle(category)}
                      disabled={isUpdating}
                    />
                    <DropdownDivider />
                    <DropdownItem
                      icon={Trash2}
                      label={category.product_count ? 'Delete (move its products first)' : 'Delete'}
                      variant="error"
                      onClick={() => handleDelete(category)}
                      disabled={category.product_count > 0}
                    />
                  </Dropdown>
                </div>
              </>
            )}
          />
        )}
      </Card>

      <Modal
        isOpen={editing !== null}
        onClose={close}
        title={editing?.id ? `Edit ${editing.name}` : 'Add Category'}
        size="md"
        isDirty={Boolean(image.pending) || hasChanges(form, formOf(editing))}
        isBusy={isBusy}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleSave} disabled={isBusy}>
              {isUploading ? 'Uploading…' : isBusy ? 'Saving…' : editing?.id ? 'Save Changes' : 'Add Category'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="Name *"
            value={form.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder="e.g., Hair Care"
            maxLength={100}
            help={
              renamed && editing.product_count
                ? `Saving renames it on its ${countText(editing.product_count)} too.`
                : 'Shoppers see this under the tile and in filters.'
            }
          />
          <ImageField
            label="Tile image"
            src={image.pending?.previewUrl || form.image_url}
            onPick={image.pick}
            onRemove={() => {
              image.clear();
              updateField('image_url', '');
            }}
            previewClassName="h-24 w-24 rounded-full"
            help="Shown in a circle. A product photo on a plain background works best."
          />
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => updateField('is_active', e.target.checked)}
              className="h-4 w-4 rounded border-gray-300 text-orange-600 focus:ring-orange-500"
            />
            <span className="text-sm font-medium text-gray-700">Show in the shop</span>
          </label>
        </div>
      </Modal>
    </>
  );
};
