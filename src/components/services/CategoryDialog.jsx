import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { useUploadServiceCategoryIconMutation } from '../../services/api/serviceCategoryApi';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { hasChanges } from '../../utils/hasChanges';
import { Button } from '../common/Button';
import { Input, Textarea } from '../common/FormElements';
import { Modal, ModalCloseButton } from '../common/Modal';

const MAX_ICON_BYTES = 5 * 1024 * 1024;

const formOf = (item) => ({
  name: item?.name || '',
  description: item?.description || '',
  icon_url: item?.icon_url || '',
  display_order: item?.display_order || 0,
  is_active: item?.is_active ?? true,
});

/**
 * Create or edit a category or subcategory. Render it only while open.
 *
 *   item      the record being edited; leave out to create
 *   noun      'category' or 'subcategory'
 *   onSave    async (data) => false when the admin backs out of a confirmation
 */
export const CategoryDialog = ({ title, item, noun, namePlaceholder, onSave, onClose }) => {
  const [initial] = useState(() => formOf(item));
  const [form, setForm] = useState(initial);
  const [icon, setIcon] = useState(null); // { file, previewUrl }
  const [isSaving, setIsSaving] = useState(false);
  const [uploadIcon] = useUploadServiceCategoryIconMutation();
  const fileInputRef = useRef(null);

  useEffect(() => () => icon && URL.revokeObjectURL(icon.previewUrl), [icon]);

  const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleIconSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please select an image file');
    if (file.size > MAX_ICON_BYTES) return toast.error('Image size should be less than 5MB');
    setIcon({ file, previewUrl: URL.createObjectURL(file) });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const iconUrl = icon ? (await uploadIcon(icon.file).unwrap()).url : form.icon_url;
      const saved = await onSave({ ...form, icon_url: iconUrl || null });
      if (saved !== false) onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, `Failed to save the ${noun}`));
    } finally {
      setIsSaving(false);
    }
  };

  const preview = icon?.previewUrl || form.icon_url;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={title}
      isDirty={Boolean(icon) || hasChanges(form, initial)}
      isBusy={isSaving}
      footer={
        <div className="form-actions">
          <ModalCloseButton />
          <Button onClick={handleSave} disabled={isSaving || !form.name.trim()}>
            {isSaving ? 'Saving…' : item ? 'Save Changes' : `Create ${noun}`}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Input
          label="Name"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          placeholder={namePlaceholder}
          required
        />
        <Textarea
          label="Description"
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          placeholder={`Brief description of this ${noun}...`}
          rows={2}
        />
        <div>
          <span className="block text-sm font-medium text-gray-700 mb-2">Icon</span>
          <div className="flex items-start gap-4">
            <div className="flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Icon image"
                onChange={handleIconSelect}
                className="hidden"
              />
              <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="w-full">
                {preview ? 'Change Image' : 'Select Image'}
              </Button>
              <p className="mt-1 text-xs text-gray-500">PNG, JPG, WebP or SVG (max 5MB)</p>
            </div>
            {preview && (
              <img src={preview} alt="Icon preview" className="h-16 w-16 shrink-0 rounded-lg border object-cover" />
            )}
          </div>
        </div>
        <Input
          label="Display Order"
          type="number"
          min="0"
          value={form.display_order}
          onChange={(e) => set('display_order', parseInt(e.target.value, 10) || 0)}
          help="Lower numbers appear first"
        />
        <label className="flex min-h-9 items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => set('is_active', e.target.checked)}
            className="h-4 w-4 rounded border-gray-300"
          />
          Active (salons can pick it when adding a service)
        </label>
      </div>
    </Modal>
  );
};
