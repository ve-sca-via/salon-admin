/**
 * Banners.jsx - Admin Carousel Banner Management
 *
 * Manage the home-screen and shop carousels without an app release:
 * - Ordered list with thumbnails (move up / down to reorder), filtered by placement
 * - Create / Edit modal with single-image upload (Cloudinary) + optional link,
 *   placement and audience
 * - Toggle active, soft-delete
 *
 * Follows the same patterns as Products.jsx (Card, Button, Modal, Badge, toast).
 */

import { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import {
  useGetAllBannersQuery,
  useCreateBannerMutation,
  useUpdateBannerMutation,
  useReorderBannersMutation,
  useDeleteBannerMutation,
  useUploadBannerImageMutation,
} from '../services/api/bannerApi';
import { Card } from '../components/common/Card';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { Input, Select } from '../components/common/FormElements';
import { FilterChips } from '../components/common/FilterChips';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { Dropdown, DropdownDivider, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { ErrorState } from '../components/common/ErrorState';
import { Badge, StatusBadge } from '../components/common/Badge';
import { toast } from 'react-toastify';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { hasChanges } from '../utils/hasChanges';
import { AUDIENCES, toOptions } from '../utils/shop';

const EMPTY_FORM = {
  title: '',
  image_url: '',
  link_url: '',
  placement: 'home',
  audience: 'all',
  is_active: true,
};

const formOf = (banner) =>
  banner
    ? {
        title: banner.title || '',
        image_url: banner.image_url || '',
        link_url: banner.link_url || '',
        placement: banner.placement || 'home',
        audience: banner.audience || 'all',
        is_active: banner.is_active ?? true,
      }
    : EMPTY_FORM;

const PLACEMENTS = { home: 'Home carousel', shop: 'Shop page' };

const nameOf = (banner) => (banner.title ? `"${banner.title}"` : 'this untitled banner');

const Banners = () => {
  const confirm = useConfirm();
  const [placementFilter, setPlacementFilter] = useState('');
  const { data, isLoading, error, refetch } = useGetAllBannersQuery(placementFilter || undefined);
  const [createBanner, { isLoading: isCreating }] = useCreateBannerMutation();
  const [updateBanner, { isLoading: isUpdating }] = useUpdateBannerMutation();
  const [reorderBanners, { isLoading: isReordering }] = useReorderBannersMutation();
  const [deleteBanner, { isLoading: isDeleting }] = useDeleteBannerMutation();
  const [uploadImage] = useUploadBannerImageMutation();

  const banners = data?.banners || [];

  // ---- Modal / form state ----
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selected, setSelected] = useState(null); // null = create
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [pendingFile, setPendingFile] = useState(null); // { file, previewUrl }
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef(null);

  const updateField = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  // Revoke object URLs when the pending preview changes / unmounts.
  useEffect(() => {
    return () => {
      if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    };
  }, [pendingFile]);

  const resetForm = () => {
    setForm({ ...EMPTY_FORM });
    setSelected(null);
    setPendingFile(null);
  };

  const openCreate = () => {
    resetForm();
    if (placementFilter) setForm({ ...EMPTY_FORM, placement: placementFilter });
    setIsModalOpen(true);
  };

  const openEdit = (banner) => {
    setSelected(banner);
    setForm(formOf(banner));
    setPendingFile(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  // ---- Image selection ----
  const handleImageSelect = (e) => {
    const file = (e.target.files || [])[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image exceeds the 5MB size limit');
      return;
    }
    if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    setPendingFile({ file, previewUrl: URL.createObjectURL(file) });
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const previewSrc = pendingFile?.previewUrl || form.image_url || '';
  const isFormValid = Boolean(previewSrc); // an image (existing or pending) is required

  const confirmHide = (banner) =>
    confirm({
      title: 'Hide banner?',
      message: `Customers will no longer see ${nameOf(banner)}. You can show it again at any time.`,
      confirmLabel: 'Hide banner',
      tone: 'danger',
    });

  // ---- Save (create or update) ----
  const handleSave = async () => {
    if (!isFormValid) {
      toast.error('A banner image is required');
      return;
    }
    if (selected?.is_active && !form.is_active && !(await confirmHide(selected))) return;
    try {
      // Upload the pending file first (if any) to get a Cloudinary URL.
      let imageUrl = form.image_url;
      if (pendingFile) {
        setIsUploading(true);
        const result = await uploadImage(pendingFile.file).unwrap();
        imageUrl = result?.url || '';
        setIsUploading(false);
        if (!imageUrl) throw new Error('Upload did not return a URL');
      }

      const payload = {
        title: form.title.trim() || undefined,
        image_url: imageUrl,
        link_url: form.link_url.trim() || undefined,
        placement: form.placement,
        audience: form.audience,
        is_active: form.is_active,
      };

      if (selected) {
        // On update, send link_url/title even when cleared so they can be removed.
        await updateBanner({
          bannerId: selected.id,
          data: {
            title: form.title.trim(),
            image_url: imageUrl,
            link_url: form.link_url.trim(),
            placement: form.placement,
            audience: form.audience,
            is_active: form.is_active,
          },
        }).unwrap();
        toast.success('Banner updated');
      } else {
        await createBanner(payload).unwrap();
        toast.success('Banner created');
      }
      closeModal();
    } catch (error) {
      setIsUploading(false);
      toast.error(getApiErrorMessage(error, 'Failed to save banner'));
    }
  };

  // ---- Toggle active ----
  const handleToggleActive = async (banner) => {
    if (banner.is_active && !(await confirmHide(banner))) return;
    try {
      await updateBanner({ bannerId: banner.id, data: { is_active: !banner.is_active } }).unwrap();
      toast.success(banner.is_active ? 'Banner hidden' : 'Banner is showing');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to update the banner'));
    }
  };

  // ---- Delete ----
  const handleDelete = async (banner) => {
    const confirmed = await confirm({
      title: 'Delete banner?',
      message: `This deletes ${nameOf(banner)} for good. To only take it down for now, hide it instead.`,
      confirmLabel: 'Delete banner',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteBanner({ bannerId: banner.id }).unwrap();
      toast.success('Banner deleted');
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to delete banner'));
    }
  };

  // ---- Reorder (move up / down) ----
  const move = async (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= banners.length) return;

    const reordered = [...banners];
    const [item] = reordered.splice(index, 1);
    reordered.splice(target, 0, item);

    // Assign sequential sort_order to the full set and persist.
    const orders = reordered.map((b, i) => ({ id: b.id, sort_order: i }));
    try {
      await reorderBanners(orders).unwrap();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to reorder banners'));
    }
  };

  // =====================================================
  // RENDER
  // =====================================================
  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Banners"
        subtitle={`Carousels on the home screen and the shop page${data ? ` (${banners.length} banner${banners.length !== 1 ? 's' : ''})` : ''}. Order here is the order shown.`}
        actions={<Button variant="primary" onClick={openCreate}>+ Add Banner</Button>}
      />

      <Card>
        <FilterChips
          label="Placement"
          showLabel
          options={[{ value: '', label: 'All' }, ...toOptions(PLACEMENTS)]}
          value={placementFilter}
          onChange={setPlacementFilter}
          className="lg:p-4"
        />
      </Card>

      {/* List */}
      <Card>
        {isLoading ? (
          <div className="p-8 text-center text-gray-500">Loading banners…</div>
        ) : error && !data ? (
          <ErrorState detail={getApiErrorMessage(error)} onRetry={refetch} />
        ) : banners.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-gray-500">No banners yet.</p>
            <p className="text-sm text-gray-400 mt-1">Add one to fill this carousel.</p>
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {banners.map((banner, index) => (
              <li key={banner.id} className="flex items-center gap-x-3 py-3 first:pt-0 last:pb-0 lg:gap-4 lg:p-4">
                {/* Order controls */}
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0 || isReordering}
                    className="w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label={`Move ${banner.title || 'untitled banner'} up`}
                    title="Move up"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === banners.length - 1 || isReordering}
                    className="w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
                    aria-label={`Move ${banner.title || 'untitled banner'} down`}
                    title="Move down"
                  >
                    ▼
                  </button>
                </div>

                {/* Position */}
                <span className="text-xs font-semibold text-gray-400 w-5 text-center max-lg:hidden">{index + 1}</span>

                {/* Thumbnail */}
                <div className="w-16 h-11 sm:w-24 sm:h-16 lg:w-32 rounded-lg border overflow-hidden flex-shrink-0 bg-gray-50">
                  {banner.image_url ? (
                    <img src={banner.image_url} alt={banner.title || 'Banner'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">No image</div>
                  )}
                </div>

                {/* Meta */}
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-gray-900 line-clamp-2 lg:truncate">{banner.title || <span className="text-gray-400 italic">Untitled</span>}</div>
                  {banner.link_url && (
                    <div className="text-xs text-blue-600 truncate mt-0.5" title={banner.link_url}>{banner.link_url}</div>
                  )}
                  <div className="mt-1 flex flex-wrap gap-1">
                    <StatusBadge status={banner.is_active ? 'active' : 'inactive'} label={banner.is_active ? 'Showing' : 'Hidden'} />
                    <Badge variant="primary">{banner.placement === 'shop' ? 'Shop' : 'Home'}</Badge>
                    {banner.audience && banner.audience !== 'all' && <Badge>{AUDIENCES[banner.audience]}</Badge>}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-1 max-sm:flex-col-reverse">
                  <Button size="sm" variant="outline" onClick={() => openEdit(banner)}>Edit</Button>
                  <Dropdown trigger={<DropdownTrigger label={`Actions for ${banner.title || 'untitled banner'}`} />}>
                    <DropdownItem
                      icon={banner.is_active ? EyeOff : Eye}
                      label={banner.is_active ? 'Hide' : 'Show'}
                      onClick={() => handleToggleActive(banner)}
                      disabled={isUpdating}
                    />
                    <DropdownDivider />
                    <DropdownItem
                      icon={Trash2}
                      label="Delete"
                      variant="error"
                      onClick={() => handleDelete(banner)}
                      disabled={isDeleting}
                    />
                  </Dropdown>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Create / Edit modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={selected ? 'Edit Banner' : 'Add New Banner'}
        size="md"
        isDirty={Boolean(pendingFile) || hasChanges(form, formOf(selected))}
        isBusy={isCreating || isUpdating || isUploading}
        footer={
          <div className="form-actions">
            <ModalCloseButton />
            <Button variant="primary" onClick={handleSave} disabled={!isFormValid || isCreating || isUpdating || isUploading}>
              {isUploading ? 'Uploading…' : (isCreating || isUpdating) ? 'Saving…' : selected ? 'Save Changes' : 'Create Banner'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Placement"
              value={form.placement}
              onChange={(e) => updateField('placement', e.target.value)}
              options={toOptions(PLACEMENTS)}
            />
            <Select
              label="Shown to"
              value={form.audience}
              onChange={(e) => updateField('audience', e.target.value)}
              options={toOptions(AUDIENCES)}
            />
          </div>

          {/* Image */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Banner Image *</label>
            {form.placement === 'shop' && previewSrc ? (
              // The shop shows banners at 2:1, rounded, without a frame: 88% of a phone's width, half the page on desktop.
              <div className="mb-2 flex flex-wrap items-end gap-4">
                <figure>
                  <div className="aspect-[2/1] w-44 overflow-hidden rounded-2xl">
                    <img src={previewSrc} alt="Banner on a phone" className="h-full w-full object-cover" />
                  </div>
                  <figcaption className="mt-1 text-xs text-gray-500">Phone</figcaption>
                </figure>
                <figure>
                  <div className="aspect-[2/1] w-64 overflow-hidden rounded-[20px]">
                    <img src={previewSrc} alt="Banner on desktop" className="h-full w-full object-cover" />
                  </div>
                  <figcaption className="mt-1 text-xs text-gray-500">Desktop</figcaption>
                </figure>
              </div>
            ) : (
              <div className="w-full aspect-[2/1] max-h-48 rounded-lg border-2 border-dashed border-gray-300 overflow-hidden bg-gray-50 flex items-center justify-center mb-2">
                {previewSrc ? (
                  <img src={previewSrc} alt="Banner preview" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-sm text-gray-400">No image selected</span>
                )}
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageSelect}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="inline-flex min-h-11 items-center gap-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-orange-400 hover:text-orange-600 transition-colors disabled:opacity-50"
            >
              {previewSrc ? 'Change image' : 'Select image'}
            </button>
            <p className="mt-1 text-xs text-gray-500">JPG, PNG, or WebP • Max 5MB • 2:1, ideally 1600×800</p>
          </div>

          {/* Title */}
          <Input
            label="Title / Caption"
            value={form.title}
            onChange={(e) => updateField('title', e.target.value)}
            placeholder="e.g., Flat 10% OFF this week"
          />

          {/* Link */}
          <Input
            label="Tap Link (optional)"
            value={form.link_url}
            onChange={(e) => updateField('link_url', e.target.value)}
            placeholder="https://… or an in-app deep link"
            help="Where the banner takes the user when tapped"
          />

          {/* Active */}
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => updateField('is_active', e.target.checked)}
              className="h-4 w-4 text-orange-600 focus:ring-orange-500 border-gray-300 rounded"
            />
            <span className="text-sm font-medium text-gray-700">Active (visible to customers)</span>
          </label>
        </div>
      </Modal>
    </div>
  );
};

export default Banners;
