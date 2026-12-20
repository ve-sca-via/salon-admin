import { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';

import { Button } from '../common/Button';
import { Input, Select, Textarea } from '../common/FormElements';
import { Modal, ModalCloseButton } from '../common/Modal';
import { SearchInput } from '../common/SearchInput';
import { useGetAllProductsQuery } from '../../services/api/productApi';
import {
  useCreateCampaignMutation,
  useUpdateCampaignMutation,
  useUploadNotificationImageMutation,
} from '../../services/api/notificationApi';
import { getApiErrorMessage } from '../../utils/apiErrorMessage';
import { hasChanges } from '../../utils/hasChanges';
import { AudienceBuilder } from './AudienceBuilder';
import { EMPTY_AUDIENCE, fromApiFilters, toApiFilters } from './audienceFilters';
import { PhonePreview } from './PhonePreview';

export const TITLE_MAX = 65;
export const BODY_MAX = 240;

// Tap targets an admin can pick. booking/order exist in the API for automatic
// (transactional) notifications and need a specific record, so they're not offered.
const ACTIONS = [
  { value: 'home', label: 'Open the app (home)' },
  { value: 'offers', label: 'Offers screen' },
  { value: 'salon', label: 'A salon' },
  { value: 'product', label: 'A product' },
  { value: 'search', label: 'Search results' },
  { value: 'url', label: 'A web link' },
];

const EMPTY = {
  title: '',
  body: '',
  image_url: '',
  actionType: 'home',
  actionId: '',
  actionQuery: '',
  actionUrl: '',
  audience: EMPTY_AUDIENCE,
};

function fromCampaign(c) {
  return {
    title: c.title || '',
    body: c.body || '',
    image_url: c.image_url || '',
    actionType: c.action?.type || 'home',
    actionId: c.action?.id || '',
    actionQuery: c.action?.query || '',
    actionUrl: c.action?.url || '',
    audience: fromApiFilters(c.filters),
  };
}

function buildAction(form) {
  switch (form.actionType) {
    case 'salon':
    case 'product':
      return { type: form.actionType, id: form.actionId };
    case 'search':
      return { type: 'search', query: form.actionQuery.trim() };
    case 'url':
      return { type: 'url', url: form.actionUrl.trim() };
    default:
      return { type: form.actionType };
  }
}

function actionProblem(form) {
  if ((form.actionType === 'salon' || form.actionType === 'product') && !form.actionId) {
    return `Pick a ${form.actionType}`;
  }
  if (form.actionType === 'search' && !form.actionQuery.trim()) return 'Enter what to search for';
  if (form.actionType === 'url' && !/^https:\/\//i.test(form.actionUrl.trim())) {
    return 'The link must start with https://';
  }
  return null;
}

function TokenButtons({ onInsert }) {
  return (
    <div className="flex gap-1.5">
      {['{first_name}', '{city}'].map((token) => (
        <button
          key={token}
          className="rounded border border-gray-200 px-1.5 py-0.5 max-lg:min-h-8 max-lg:px-2 font-mono text-xs text-gray-600 hover:border-orange-400 hover:text-orange-600"
          onClick={() => onInsert(token)}
          type="button"
        >
          + {token}
        </button>
      ))}
    </div>
  );
}

function Counter({ value, max }) {
  return (
    <span className={`text-xs ${value.length > max ? 'text-red-600' : 'text-gray-400'}`}>
      {value.length}/{max}
    </span>
  );
}

/** Pick one product by searching the catalogue. */
function ProductPicker({ value, onChange }) {
  const [search, setSearch] = useState('');
  const { data } = useGetAllProductsQuery({ search: search || undefined, limit: 20 });
  const products = data?.products || [];
  const options = [{ value: '', label: products.length ? 'Choose a product…' : 'No products found' }].concat(
    products.map((p) => ({ value: p.id, label: p.name })),
  );
  if (value && !products.some((p) => p.id === value)) options.push({ value, label: 'Current product' });
  return (
    <div className="space-y-1">
      <SearchInput label="Search products" onChange={setSearch} placeholder="Search products" value={search} />
      <Select aria-label="Product" onChange={(e) => onChange(e.target.value)} options={options} value={value} />
    </div>
  );
}

/**
 * Create / edit a campaign (draft or scheduled). `campaign` null = new;
 * `seed` pre-fills a new draft (duplicate).
 */
export function CampaignEditor({ isOpen, onClose, campaign, seed, salons }) {
  const [form, setForm] = useState(EMPTY);
  const [initialForm, setInitialForm] = useState(EMPTY);
  const [pendingFile, setPendingFile] = useState(null); // { file, previewUrl }
  const fileRef = useRef(null);

  const [createCampaign, { isLoading: isCreating }] = useCreateCampaignMutation();
  const [updateCampaign, { isLoading: isUpdating }] = useUpdateCampaignMutation();
  const [uploadImage, { isLoading: isUploading }] = useUploadNotificationImageMutation();

  useEffect(() => {
    if (!isOpen) return;
    const opening = campaign ? fromCampaign(campaign) : seed ? fromCampaign(seed) : EMPTY;
    setForm(opening);
    setInitialForm(opening);
    setPendingFile(null);
  }, [isOpen, campaign, seed]);

  useEffect(
    () => () => {
      if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    },
    [pendingFile],
  );

  const set = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const insertToken = (field, token) => set(field, `${form[field]}${form[field] && !form[field].endsWith(' ') ? ' ' : ''}${token}`);

  const handleImage = (e) => {
    const file = (e.target.files || [])[0];
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Please select an image file');
    if (file.size > 5 * 1024 * 1024) return toast.error('Image exceeds the 5MB size limit');
    if (pendingFile?.previewUrl) URL.revokeObjectURL(pendingFile.previewUrl);
    setPendingFile({ file, previewUrl: URL.createObjectURL(file) });
  };
  const removeImage = () => {
    setPendingFile(null);
    set('image_url', '');
  };

  const problem =
    (!form.title.trim() && 'Add a title') ||
    (!form.body.trim() && 'Add a message') ||
    (form.title.length > TITLE_MAX && `Title is over ${TITLE_MAX} characters`) ||
    (form.body.length > BODY_MAX && `Message is over ${BODY_MAX} characters`) ||
    actionProblem(form);
  const busy = isCreating || isUpdating || isUploading;

  const handleSave = async () => {
    if (problem) return toast.error(problem);
    try {
      let imageUrl = form.image_url || null;
      if (pendingFile) {
        const uploaded = await uploadImage(pendingFile.file).unwrap();
        imageUrl = uploaded?.url || null;
        if (!imageUrl) throw new Error('Upload did not return a URL');
      }
      const data = {
        title: form.title.trim(),
        body: form.body.trim(),
        image_url: imageUrl,
        action: buildAction(form),
        filters: toApiFilters(form.audience),
      };
      if (campaign) {
        await updateCampaign({ campaignId: campaign.id, data }).unwrap();
        toast.success('Notification updated');
      } else {
        await createCampaign(data).unwrap();
        toast.success('Draft saved');
      }
      onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Couldn't save the notification"));
    }
  };

  const previewImage = pendingFile?.previewUrl || form.image_url || null;
  const salonOptions = [{ value: '', label: 'Choose a salon…' }].concat(
    salons.map((s) => ({ value: s.id, label: s.city ? `${s.business_name} — ${s.city}` : s.business_name })),
  );

  return (
    <Modal
      footer={
        <div className="flex items-center justify-between gap-2 max-sm:flex-col max-sm:items-stretch">
          <span className={`text-xs text-gray-600 ${problem ? '' : 'max-sm:hidden'}`}>
            {problem
              ? `To save: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`
              : campaign?.status === 'scheduled'
                ? 'Still scheduled after saving.'
                : 'Saved as a draft. Send or schedule it from the list.'}
          </span>
          <div className="form-actions max-sm:w-full">
            <ModalCloseButton />
            <Button disabled={busy || Boolean(problem)} onClick={handleSave}>
              {isUploading ? 'Uploading…' : busy ? 'Saving…' : campaign ? 'Save changes' : 'Save draft'}
            </Button>
          </div>
        </div>
      }
      isOpen={isOpen}
      isBusy={busy}
      isDirty={Boolean(pendingFile) || hasChanges(form, initialForm)}
      onClose={onClose}
      size="xl"
      title={campaign ? 'Edit notification' : 'New notification'}
    >
      <div className="grid grid-cols-1 gap-5 lg:gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-5 lg:space-y-6">
          {/* ---- Message ---- */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Message</h3>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <TokenButtons onInsert={(t) => insertToken('title', t)} />
                <Counter max={TITLE_MAX} value={form.title} />
              </div>
              <Input
                label="Title"
                maxLength={TITLE_MAX + 20}
                onChange={(e) => set('title', e.target.value)}
                placeholder="Dullness detected 👋"
                value={form.title}
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <TokenButtons onInsert={(t) => insertToken('body', t)} />
                <Counter max={BODY_MAX} value={form.body} />
              </div>
              <Textarea
                label="Message"
                maxLength={BODY_MAX + 40}
                onChange={(e) => set('body', e.target.value)}
                placeholder="{first_name}, your skin deserves a facial. 20% off at salons in {city} this week."
                rows={3}
                value={form.body}
              />
            </div>

            <div>
              <span className="mb-1 block text-sm font-medium text-gray-700">Image (optional)</span>
              <input accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImage} ref={fileRef} type="file" />
              <div className="flex items-center gap-3">
                {previewImage ? (
                  <img alt="Notification" className="h-14 w-14 rounded-lg border object-cover" src={previewImage} />
                ) : null}
                <Button onClick={() => fileRef.current?.click()} size="sm" variant="outline">
                  {previewImage ? 'Change image' : 'Add image'}
                </Button>
                {previewImage ? (
                  <Button onClick={removeImage} size="sm" variant="outline">
                    Remove
                  </Button>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-gray-500">Shown in the in-app inbox. JPG, PNG or WebP, max 5MB.</p>
            </div>
          </section>

          {/* ---- Tap target ---- */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">When tapped</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Select
                label="Open"
                onChange={(e) => setForm((prev) => ({ ...prev, actionType: e.target.value, actionId: '' }))}
                options={ACTIONS}
                value={form.actionType}
              />
              {form.actionType === 'salon' ? (
                <Select
                  label="Salon"
                  onChange={(e) => set('actionId', e.target.value)}
                  options={salonOptions}
                  value={form.actionId}
                />
              ) : null}
              {form.actionType === 'product' ? (
                <div>
                  <span className="mb-1 block text-sm font-medium text-gray-700">Product</span>
                  <ProductPicker onChange={(id) => set('actionId', id)} value={form.actionId} />
                </div>
              ) : null}
              {form.actionType === 'search' ? (
                <Input
                  label="Search for"
                  onChange={(e) => set('actionQuery', e.target.value)}
                  placeholder="facial"
                  value={form.actionQuery}
                />
              ) : null}
              {form.actionType === 'url' ? (
                <Input
                  label="Link"
                  onChange={(e) => set('actionUrl', e.target.value)}
                  placeholder="https://www.lubist.com/blog/…"
                  value={form.actionUrl}
                />
              ) : null}
            </div>
          </section>

          {/* ---- Audience ---- */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Who gets it</h3>
            <AudienceBuilder onChange={(audience) => set('audience', audience)} salons={salons} value={form.audience} />
          </section>
        </div>

        <aside className="lg:sticky lg:top-0 lg:self-start">
          <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Preview</h3>
          <PhonePreview body={form.body} imageUrl={previewImage} title={form.title} />
        </aside>
      </div>
    </Modal>
  );
}
