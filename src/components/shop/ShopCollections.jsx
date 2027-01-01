import { useEffect, useState } from 'react';
import { Eye, EyeOff, Trash2, X } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  useGetAllProductsQuery,
  useGetShopCollectionsQuery,
  useCreateShopCollectionMutation,
  useUpdateShopCollectionMutation,
  useSetShopCollectionItemsMutation,
  useReorderShopCollectionsMutation,
  useDeleteShopCollectionMutation,
  useUploadProductImageMutation,
} from '../../services/api/productApi';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Input, Select } from '../common/FormElements';
import { Modal, ModalCloseButton } from '../common/Modal';
import { Dropdown, DropdownDivider, DropdownItem, DropdownTrigger } from '../common/Dropdown';
import { ErrorState } from '../common/ErrorState';
import { Badge, StatusBadge } from '../common/Badge';
import { SearchInput } from '../common/SearchInput';
import { SortableList } from '../common/SortableList';
import { ImageField } from './ImageField';
import { useConfirm } from '../../hooks/useConfirm';
import { usePendingImage } from '../../hooks/usePendingImage';
import { useVisibleErrors } from '../../hooks/useVisibleErrors';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { formatDateTime, isoToLocalInput, localInputToIso } from '../../utils/format';
import { hasChanges } from '../../utils/hasChanges';
import { AUDIENCES, toOptions } from '../../utils/shop';

const KINDS = { row: 'Product row', flash_deal: 'Flash deal' };

const EMPTY_FORM = {
  title: '',
  subtitle: '',
  kind: 'row',
  audience: 'all',
  starts_at: '',
  ends_at: '',
  discount_percent: '',
  image_url: '',
  is_active: true,
};

const formOf = (collection) =>
  collection?.id
    ? {
        title: collection.title,
        subtitle: collection.subtitle || '',
        kind: collection.kind,
        audience: collection.audience,
        starts_at: isoToLocalInput(collection.starts_at),
        ends_at: isoToLocalInput(collection.ends_at),
        discount_percent: collection.discount_percent ?? '',
        image_url: collection.image_url || '',
        is_active: collection.is_active,
      }
    : EMPTY_FORM;

const itemOfProduct = (p) => ({
  product_id: p.id,
  name: p.name,
  image_url: p.image_urls?.[0] || null,
  is_active: p.is_active,
  stock_quantity: p.stock_quantity ?? 0,
});

// Mirrors the server's rules.
const findErrors = (form) => {
  const errors = {};
  if (!form.title.trim()) errors.title = 'Title is required';
  if (form.kind === 'flash_deal' && !form.ends_at) errors.ends_at = 'A flash deal needs an end: it drives the countdown';
  else if (form.starts_at && form.ends_at && new Date(form.ends_at) <= new Date(form.starts_at)) {
    errors.ends_at = 'Must be after the start';
  }
  const percent = Number(form.discount_percent);
  if (form.kind === 'flash_deal' && !(percent >= 1 && percent <= 90)) {
    errors.discount_percent = 'Enter a discount between 1 and 90%';
  }
  return errors;
};

const collectionStatus = (c) => {
  const now = Date.now();
  if (!c.is_active) return 'hidden';
  if (c.starts_at && new Date(c.starts_at).getTime() > now) return 'scheduled';
  if (c.ends_at && new Date(c.ends_at).getTime() <= now) return 'ended';
  return 'live';
};

const Countdown = ({ endsAt }) => {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.floor((new Date(endsAt).getTime() - now) / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  if (left === 0) return <span className="text-xs font-medium text-gray-500">Ended just now</span>;
  return (
    <span className="font-mono text-xs font-medium text-orange-700">
      Ends in {Math.floor(left / 3600)}h {pad(Math.floor((left % 3600) / 60))}m {pad(left % 60)}s
    </span>
  );
};

const scheduleText = (c) => {
  if (c.starts_at && c.ends_at) return `${formatDateTime(c.starts_at)} to ${formatDateTime(c.ends_at)}`;
  if (c.ends_at) return `Until ${formatDateTime(c.ends_at)}`;
  if (c.starts_at) return `From ${formatDateTime(c.starts_at)}`;
  return 'Always on';
};

const Thumb = ({ src }) => (
  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#f6f4f1]">
    {src && <img src={src} alt="" className="h-full w-full object-contain p-1" />}
  </div>
);

export const ShopCollections = () => {
  const confirm = useConfirm();
  const { data, isLoading, error, refetch } = useGetShopCollectionsQuery();
  const [createCollection, { isLoading: isCreating }] = useCreateShopCollectionMutation();
  const [updateCollection, { isLoading: isUpdating }] = useUpdateShopCollectionMutation();
  const [saveItems, { isLoading: isSavingItems }] = useSetShopCollectionItemsMutation();
  const [reorderCollections, { isLoading: isReordering }] = useReorderShopCollectionsMutation();
  const [deleteCollection] = useDeleteShopCollectionMutation();
  const [uploadImage, { isLoading: isUploading }] = useUploadProductImageMutation();
  const image = usePendingImage();

  const collections = data?.collections || [];
  const [editing, setEditing] = useState(null); // null = closed, {} = new
  const [form, setForm] = useState(EMPTY_FORM);
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const { formRef, errorProps, checkForm, reset: resetErrors } = useVisibleErrors(findErrors(form));

  const { data: found, isFetching: isSearching } = useGetAllProductsQuery(
    { search, limit: 8 },
    { skip: !search || editing === null }
  );
  const results = search ? found?.products || [] : [];

  const savedIds = (editing?.items || []).map((i) => i.product_id);
  const itemIds = items.map((i) => i.product_id);
  const itemsChanged = itemIds.join() !== savedIds.join();
  const isBusy = isCreating || isUpdating || isSavingItems || isUploading;

  const open = (collection = {}) => {
    setEditing(collection);
    setForm(formOf(collection));
    setItems(collection.items || []);
    setSearch('');
    image.clear();
    resetErrors();
  };
  const close = () => setEditing(null);

  const confirmHide = (collection) =>
    confirm({
      title: `Hide ${collection.title}?`,
      message: 'The row leaves the shop straight away. You can show it again at any time.',
      confirmLabel: 'Hide collection',
      tone: 'danger',
    });

  const handleSave = async () => {
    if (!checkForm()) return;
    if (editing.is_active && !form.is_active && !(await confirmHide(editing))) return;
    try {
      const imageUrl = await image.upload(uploadImage, form.image_url);
      if (image.pending) {
        // Keep the upload, so a retry after a failed item save doesn't send the file again.
        updateField('image_url', imageUrl);
        image.clear();
      }
      const fields = {
        title: form.title.trim(),
        subtitle: form.subtitle.trim() || null,
        kind: form.kind,
        audience: form.audience,
        starts_at: localInputToIso(form.starts_at),
        ends_at: localInputToIso(form.ends_at),
        discount_percent: form.kind === 'flash_deal' ? Number(form.discount_percent) : null,
        image_url: imageUrl || null,
        is_active: form.is_active,
      };
      let id = editing.id;
      if (id) {
        await updateCollection({ collectionId: id, data: fields }).unwrap();
      } else {
        // A new collection leaves blanks out instead of clearing them.
        const created = await createCollection(
          Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null))
        ).unwrap();
        id = created.collection.id;
        setEditing(created.collection); // a retry after a failed item save must not create it twice
      }
      if (itemsChanged) {
        try {
          await saveItems({ collectionId: id, productIds: itemIds }).unwrap();
        } catch (err) {
          toast.error(getApiErrorMessage(err, 'The collection is saved but its products are not. Save again to retry.'));
          return;
        }
      }
      toast.success(editing.id ? 'Collection saved' : 'Collection added');
      close();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to save the collection'));
    }
  };

  const handleToggle = async (collection) => {
    if (collection.is_active && !(await confirmHide(collection))) return;
    try {
      await updateCollection({ collectionId: collection.id, data: { is_active: !collection.is_active } }).unwrap();
      toast.success(collection.is_active ? 'Collection hidden' : 'Collection is showing');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to update the collection'));
    }
  };

  const handleDelete = async (collection) => {
    const ok = await confirm({
      title: `Delete ${collection.title}?`,
      message: 'The collection is removed for good. Its products are not affected. To take it down for now, hide it instead.',
      confirmLabel: 'Delete collection',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      await deleteCollection(collection.id).unwrap();
      toast.success('Collection deleted');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete the collection'));
    }
  };

  const handleReorder = async (next) => {
    try {
      await reorderCollections(next.map((c, i) => ({ id: c.id, sort_order: i }))).unwrap();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to reorder collections'));
      throw err;
    }
  };

  return (
    <>
      <Card>
        <div className="flex items-center justify-between gap-3 pb-3 lg:p-4">
          <p className="text-sm text-gray-500">Rows and flash deals appear in the shop in this order, under the categories.</p>
          <Button variant="primary" onClick={() => open()}>+ Add Collection</Button>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading collections…</div>
        ) : error && !data ? (
          <ErrorState detail={getApiErrorMessage(error)} onRetry={refetch} />
        ) : collections.length === 0 ? (
          <p className="p-10 text-center text-gray-500">No collections yet.</p>
        ) : (
          <SortableList
            items={collections}
            getKey={(c) => c.id}
            getLabel={(c) => c.title}
            onReorder={handleReorder}
            disabled={isReordering}
            renderItem={(collection) => {
              const status = collectionStatus(collection);
              return (
                <>
                  <Thumb src={collection.image_url || collection.items[0]?.image_url} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-gray-900">{collection.title}</div>
                    {collection.subtitle && <div className="truncate text-sm text-gray-500">{collection.subtitle}</div>}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <StatusBadge status={status} />
                      <Badge variant={collection.kind === 'flash_deal' ? 'warning' : 'primary'}>{KINDS[collection.kind]}</Badge>
                      {collection.kind === 'flash_deal' && <span>{collection.discount_percent}% off</span>}
                      {collection.audience !== 'all' && <Badge>{AUDIENCES[collection.audience]}</Badge>}
                      <span className={collection.items.length ? '' : 'text-amber-700'}>
                        {collection.items.length ? `${collection.items.length} products` : 'No products: not shown'}
                      </span>
                      {collection.kind === 'flash_deal' && status === 'live' ? (
                        <Countdown endsAt={collection.ends_at} />
                      ) : (
                        <span>{scheduleText(collection)}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 max-sm:flex-col-reverse">
                    <Button size="sm" variant="outline" onClick={() => open(collection)}>Edit</Button>
                    <Dropdown trigger={<DropdownTrigger label={`Actions for ${collection.title}`} />}>
                      <DropdownItem
                        icon={collection.is_active ? EyeOff : Eye}
                        label={collection.is_active ? 'Hide' : 'Show'}
                        onClick={() => handleToggle(collection)}
                        disabled={isUpdating}
                      />
                      <DropdownDivider />
                      <DropdownItem icon={Trash2} label="Delete" variant="error" onClick={() => handleDelete(collection)} />
                    </Dropdown>
                  </div>
                </>
              );
            }}
          />
        )}
      </Card>

      <Modal
        isOpen={editing !== null}
        onClose={close}
        title={editing?.id ? `Edit ${editing.title}` : 'Add Collection'}
        size="lg"
        isDirty={Boolean(image.pending) || itemsChanged || hasChanges(form, formOf(editing))}
        isBusy={isBusy}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleSave} disabled={isBusy}>
              {isUploading ? 'Uploading…' : isBusy ? 'Saving…' : editing?.id ? 'Save Changes' : 'Add Collection'}
            </Button>
          </div>
        }
      >
        <div ref={formRef} className="space-y-4">
          <Input
            label="Title *"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder="e.g., Weekend flash deal"
            maxLength={80}
            {...errorProps('title')}
          />
          <Input
            label="Subtitle"
            value={form.subtitle}
            onChange={(e) => updateField('subtitle', e.target.value)}
            placeholder="e.g., Picked for the weekend"
            maxLength={160}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Kind"
              value={form.kind}
              onChange={(e) => updateField('kind', e.target.value)}
              options={toOptions(KINDS)}
              help={form.kind === 'flash_deal' ? 'Shown in a highlighted band with a countdown. Prices drop until it ends.' : undefined}
            />
            <Select
              label="Shown to"
              value={form.audience}
              onChange={(e) => updateField('audience', e.target.value)}
              options={toOptions(AUDIENCES)}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Starts"
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => updateField('starts_at', e.target.value)}
              help="Blank = straight away"
            />
            <Input
              label={form.kind === 'flash_deal' ? 'Ends *' : 'Ends'}
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => updateField('ends_at', e.target.value)}
              help={form.kind === 'flash_deal' ? undefined : 'Blank = no end'}
              {...errorProps('ends_at')}
            />
          </div>
          {form.kind === 'flash_deal' && (
            <Input
              label="Discount % *"
              type="number"
              min="1"
              max="90"
              step="0.01"
              value={form.discount_percent}
              onChange={(e) => updateField('discount_percent', e.target.value)}
              help="Taken off the price each buyer already pays (sale or wholesale price). Coupons still work on top."
              {...errorProps('discount_percent')}
            />
          )}
          <ImageField
            label="Tile image (optional)"
            src={image.pending?.previewUrl || form.image_url}
            onPick={image.pick}
            onRemove={() => {
              image.clear();
              updateField('image_url', '');
            }}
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

          <fieldset className="min-w-0 space-y-3 border-t border-gray-100 pt-4">
            <legend className="text-sm font-medium text-gray-700">Products ({items.length})</legend>
            <p className="text-xs text-gray-500">
              Shown in this order. Hidden and out-of-stock products are left out of the shop automatically.
            </p>
            <SearchInput label="Find products to add" placeholder="Search products to add" value={search} onChange={setSearch} />
            {search && (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200" aria-label="Search results">
                {isSearching && !results.length ? (
                  <li className="p-3 text-sm text-gray-500">Searching…</li>
                ) : results.length === 0 ? (
                  <li className="p-3 text-sm text-gray-500">No products match “{search}”.</li>
                ) : (
                  results.map((p) => {
                    const added = itemIds.includes(p.id);
                    return (
                      <li key={p.id} className="flex items-center gap-3 p-2">
                        <Thumb src={p.image_urls?.[0]} />
                        <span className="min-w-0 flex-1 truncate text-sm text-gray-800">{p.name}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={added}
                          onClick={() => setItems((prev) => [...prev, itemOfProduct(p)])}
                          aria-label={`Add ${p.name}`}
                        >
                          {added ? 'Added' : 'Add'}
                        </Button>
                      </li>
                    );
                  })
                )}
              </ul>
            )}
            {items.length > 0 && (
              <SortableList
                items={items}
                getKey={(i) => i.product_id}
                getLabel={(i) => i.name}
                onReorder={setItems}
                renderItem={(item) => (
                  <>
                    <Thumb src={item.image_url} />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2 text-sm text-gray-900">{item.name}</div>
                      {(!item.is_active || item.stock_quantity <= 0) && (
                        <div className="text-xs text-amber-700">
                          {!item.is_active ? 'Inactive: not shown' : 'Out of stock: not shown'}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((i) => i.product_id !== item.product_id))}
                      aria-label={`Remove ${item.name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  </>
                )}
              />
            )}
          </fieldset>
        </div>
      </Modal>
    </>
  );
};
