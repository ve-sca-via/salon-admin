import { useState } from 'react';
import { CreditCard, Eye, EyeOff, Lock, Plus, Settings, SlidersHorizontal, Trophy } from 'lucide-react';
import { toast } from 'react-toastify';
import {
  useGetSystemConfigsQuery,
  useUpdateSystemConfigMutation,
  useCreateSystemConfigMutation,
  useDeleteSystemConfigMutation,
  useGetAvailableSystemConfigKeysQuery,
} from '../services/api/configApi';
import { StatusBadge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { Dropdown, DropdownItem, DropdownTrigger } from '../components/common/Dropdown';
import { ErrorState } from '../components/common/ErrorState';
import { Input, Select, Textarea } from '../components/common/FormElements';
import { Modal, ModalCloseButton } from '../components/common/Modal';
import { PageHeader } from '../components/common/PageHeader';
import { useConfirm } from '../hooks/useConfirm';
import { getApiErrorMessage } from '../utils/apiErrorMessage';
import { formatDateTime } from '../utils/format';
import { hasChanges } from '../utils/hasChanges';

const GROUPS = [
  { name: 'Payments', icon: CreditCard, has: (key) => key.includes('fee') || key.includes('commission') },
  { name: 'RM Scoring', icon: Trophy, has: (key) => key.includes('rm_score') },
  {
    name: 'Limits & Rules',
    icon: SlidersHorizontal,
    has: (key) => key.includes('limit') || key.includes('max') || key.includes('window'),
  },
  {
    name: 'Sensitive',
    icon: Lock,
    has: (key) => key.includes('razorpay') || key.includes('key') || key.includes('secret'),
  },
  { name: 'General', icon: Settings, has: () => true },
];

const TYPE_OPTIONS = [
  { value: 'string', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'True / false' },
  { value: 'json', label: 'JSON' },
];
const typeLabel = (type) => TYPE_OPTIONS.find((option) => option.value === type)?.label || type;

const isSensitive = (key) => key.includes('key') || key.includes('secret') || key.includes('password');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-/i;

const formOf = (config) => ({
  config_key: config?.config_key || '',
  config_value: config?.config_value ?? '',
  config_type: config?.config_type || 'string',
  description: config?.description || '',
  is_active: config?.is_active ?? true,
});

/** Text input that hides a secret until asked. */
const ValueInput = ({ configKey, ...props }) => {
  const [isShown, setIsShown] = useState(false);
  if (!isSensitive(configKey)) return <Input label="Value *" {...props} />;
  const Icon = isShown ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input label="Value *" type={isShown ? 'text' : 'password'} autoComplete="off" className="pr-11" {...props} />
      <button
        type="button"
        onClick={() => setIsShown(!isShown)}
        aria-label={isShown ? 'Hide value' : 'Show value'}
        className="absolute right-1 top-7 rounded p-2 text-gray-500 hover:text-gray-700"
      >
        <Icon className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
};

/** Create (no config) or edit a setting. Render it only while open. */
const ConfigDialog = ({ config, label, choices, onSave, onClose }) => {
  const [initial] = useState(() => formOf(config));
  const [form, setForm] = useState(initial);
  const [isSaving, setIsSaving] = useState(false);
  const set = (changes) => setForm((prev) => ({ ...prev, ...changes }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if ((await onSave(form, initial)) !== false) onClose();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Failed to save the setting'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={config ? `Edit ${label}` : 'Add a setting'}
      isDirty={hasChanges(form, initial)}
      isBusy={isSaving}
      footer={
        <div className="form-actions">
          <ModalCloseButton />
          <Button
            type="submit"
            form="config-form"
            disabled={isSaving || !form.config_key || String(form.config_value).trim() === '' || (config && !hasChanges(form, initial))}
          >
            {isSaving ? 'Saving…' : config ? 'Save Changes' : 'Add setting'}
          </Button>
        </div>
      }
    >
      <form id="config-form" onSubmit={handleSubmit} className="space-y-4">
        {!config && (
          <Select
            label="Setting *"
            value={form.config_key}
            onChange={(e) => {
              const choice = choices.find((c) => c.config_key === e.target.value);
              set({ config_key: choice.config_key, description: choice.description, config_type: choice.config_type });
            }}
            options={[
              ...(form.config_key ? [] : [{ value: '', label: 'Select a setting…' }]),
              ...choices.map((c) => ({ value: c.config_key, label: `${c.label} (${c.config_key})` })),
            ]}
            help={choices.length === 0 ? 'Every available setting has already been added.' : undefined}
          />
        )}
        <ValueInput
          configKey={form.config_key}
          value={form.config_value}
          onChange={(e) => set({ config_value: e.target.value })}
          help="Takes effect immediately after saving"
        />
        <Select
          label="Type"
          value={form.config_type}
          onChange={(e) => set({ config_type: e.target.value })}
          options={TYPE_OPTIONS}
        />
        <Textarea
          label="Description"
          value={form.description}
          onChange={(e) => set({ description: e.target.value })}
          placeholder="What this setting does"
        />
        <label className="flex min-h-9 items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => set({ is_active: e.target.checked })}
            className="h-4 w-4 rounded border-gray-300"
          />
          Active
        </label>
      </form>
    </Modal>
  );
};

const SettingRow = ({ config, label, onEdit, onDelete, isDeleting }) => {
  const [isShown, setIsShown] = useState(false);
  const secret = isSensitive(config.config_key);
  const Icon = isShown ? EyeOff : Eye;
  const editedBy = config.updated_by && !UUID.test(config.updated_by) ? config.updated_by : null;

  return (
    <div className={`rounded-lg border border-gray-200 p-3 lg:p-4 ${config.is_active ? '' : 'bg-gray-50'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 wrap-anywhere">
          <h3 className="text-base font-semibold text-gray-900">
            {label}{' '}
            {!config.is_active && <StatusBadge status="inactive" size="sm" />}
          </h3>
          {label !== config.config_key && (
            <p className="font-mono text-xs text-gray-500">{config.config_key}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" variant="outline" onClick={onEdit}>Edit</Button>
          <Dropdown trigger={<DropdownTrigger label={`Actions for ${label}`} />}>
            <DropdownItem label="Delete" variant="error" onClick={onDelete} disabled={isDeleting} />
          </Dropdown>
        </div>
      </div>

      {config.description && <p className="mt-1 text-sm text-gray-600">{config.description}</p>}

      <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
        <span className="min-w-0 break-all font-mono text-sm font-semibold text-gray-900">
          {secret && !isShown ? '••••••••••••' : String(config.config_value)}
        </span>
        {secret && (
          <button
            type="button"
            onClick={() => setIsShown(!isShown)}
            aria-label={isShown ? `Hide the value of ${label}` : `Show the value of ${label}`}
            className="rounded p-2 text-gray-500 hover:text-gray-700"
          >
            <Icon className="h-5 w-5" aria-hidden />
          </button>
        )}
      </div>

      <p className="mt-2 text-xs text-gray-500 wrap-anywhere">
        Updated {formatDateTime(config.updated_at)}
        {editedBy && ` by ${editedBy}`}
      </p>
    </div>
  );
};

export const SystemConfig = () => {
  const confirm = useConfirm();
  const { data: configsData, isLoading, error, refetch } = useGetSystemConfigsQuery();
  const { data: availableKeys = [] } = useGetAvailableSystemConfigKeysQuery();
  const [updateConfig] = useUpdateSystemConfigMutation();
  const [createConfig] = useCreateSystemConfigMutation();
  const [deleteConfig, { isLoading: isDeleting }] = useDeleteSystemConfigMutation();
  const [dialog, setDialog] = useState(null); // { config } while the form is open

  const configs = Array.isArray(configsData) ? configsData : (configsData?.data || []);
  const labelOf = (key) => availableKeys.find((c) => c.config_key === key)?.label || key;
  const choices = availableKeys.filter((c) => !configs.some((config) => config.config_key === c.config_key));

  const handleSave = async (form, initial) => {
    if (!dialog.config) {
      await createConfig(form).unwrap();
      toast.success('Setting added');
      return true;
    }

    const key = initial.config_key;
    const label = labelOf(key);
    // Everything but the description changes how the platform behaves.
    const changes = [
      form.config_value !== initial.config_value &&
        (isSensitive(key) ? `${label}: a new value` : `${label}: ${initial.config_value} → ${form.config_value}`),
      form.config_type !== initial.config_type &&
        `Type: ${typeLabel(initial.config_type)} → ${typeLabel(form.config_type)}`,
      form.is_active !== initial.is_active &&
        `Status: ${initial.is_active ? 'Active → Inactive' : 'Inactive → Active'}`,
    ].filter(Boolean);
    if (changes.length > 0) {
      const confirmed = await confirm({
        title: `Change ${label}?`,
        message: 'This takes effect immediately.',
        details: changes,
        confirmLabel: 'Save change',
      });
      if (!confirmed) return false;
    }

    const { config_key: configKey, ...data } = form;
    await updateConfig({ configKey, data }).unwrap();
    toast.success(`${label} updated`);
    return true;
  };

  const handleDelete = async (config) => {
    const key = config.config_key;
    const confirmed = await confirm({
      title: `Delete ${labelOf(key)}?`,
      message: 'The platform will fall back to its built-in default, if there is one. This takes effect immediately.',
      details: [`Key: ${key}`, `Current value: ${isSensitive(key) ? '••••••••' : config.config_value}`],
      confirmLabel: 'Delete setting',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await deleteConfig(key).unwrap();
      toast.success(`${labelOf(key)} deleted`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to delete the setting'));
    }
  };

  const grouped = GROUPS.map((group) => ({
    ...group,
    configs: configs.filter((c) => GROUPS.find((g) => g.has(c.config_key)) === group),
  })).filter((group) => group.configs.length > 0);

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Fees, limits and platform settings. Changes take effect immediately."
        actions={
          <Button onClick={() => setDialog({ config: null })} disabled={!configsData}>
            <Plus className="mr-1 h-5 w-5" aria-hidden />
            Add setting
          </Button>
        }
      />

      {isLoading && (
        <div className="space-y-3" aria-busy="true" aria-label="Loading settings">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 animate-pulse rounded-xl bg-gray-200" />
          ))}
        </div>
      )}

      {error && (
        <Card>
          <ErrorState
            message={configsData ? "Couldn't refresh the settings. You may be seeing older values." : undefined}
            detail={getApiErrorMessage(error)}
            onRetry={refetch}
          />
        </Card>
      )}

      {configsData && configs.length === 0 && (
        <Card>
          <p className="py-8 text-center text-gray-600">
            No settings have been added, so the platform uses its built-in defaults. Use &quot;Add setting&quot; to
            change one.
          </p>
        </Card>
      )}

      {grouped.map((group) => (
        <Card key={group.name}>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold text-gray-900">
            <group.icon className="h-5 w-5 text-gray-500" aria-hidden />
            {group.name}
          </h2>
          <div className="space-y-3">
            {group.configs.map((config) => (
              <SettingRow
                key={config.id}
                config={config}
                label={labelOf(config.config_key)}
                onEdit={() => setDialog({ config })}
                onDelete={() => handleDelete(config)}
                isDeleting={isDeleting}
              />
            ))}
          </div>
        </Card>
      ))}

      {dialog && (
        <ConfigDialog
          config={dialog.config}
          label={dialog.config && labelOf(dialog.config.config_key)}
          choices={choices}
          onSave={handleSave}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};
