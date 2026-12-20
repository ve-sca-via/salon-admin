import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useConfirm } from '../../hooks/useConfirm';
import { ConfirmProvider } from './ConfirmDialog';

const onAnswer = vi.fn();

function Asker(options) {
  const confirm = useConfirm();
  const [, rerender] = useState(0);
  return (
    <button
      onClick={async () => {
        onAnswer(await confirm(options));
        rerender((n) => n + 1);
      }}
    >
      Start
    </button>
  );
}

const open = async (options) => {
  onAnswer.mockClear();
  const user = userEvent.setup();
  render(
    <ConfirmProvider>
      <Asker title="Deactivate salon?" message="It will be hidden." confirmLabel="Deactivate salon" {...options} />
    </ConfirmProvider>
  );
  await user.click(screen.getByRole('button', { name: 'Start' }));
  return { user, dialog: screen.getByRole('dialog', { name: 'Deactivate salon?' }) };
};

describe('ConfirmDialog', () => {
  it('answers true on confirm, closes, and returns focus', async () => {
    const { user, dialog } = await open({ details: ['Customers cannot book it'] });
    expect(within(dialog).getByText('Customers cannot book it')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate salon' }));
    expect(onAnswer.mock.calls).toEqual([[true]]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start' })).toHaveFocus();
  });

  it.each([
    ['Cancel', (user, dialog) => user.click(within(dialog).getByRole('button', { name: 'Cancel' }))],
    ['the X', (user, dialog) => user.click(within(dialog).getByRole('button', { name: 'Close dialog' }))],
    ['Escape', (user) => user.keyboard('{Escape}')],
    ['the backdrop', (user) => user.click(screen.getByTestId('modal-backdrop'))],
  ])('answers false on %s', async (_name, act) => {
    const { user, dialog } = await open();
    await act(user, dialog);
    expect(onAnswer.mock.calls).toEqual([[false]]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('focuses Cancel on a danger dialog, so Enter cannot confirm by accident', async () => {
    const { user, dialog } = await open({ tone: 'danger' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(onAnswer.mock.calls).toEqual([[false]]);
  });

  it('needs the exact text before it can be confirmed', async () => {
    const { user, dialog } = await open({ requireText: 'DELETE' });
    const button = within(dialog).getByRole('button', { name: 'Deactivate salon' });
    expect(button).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'delete');
    expect(button).toBeDisabled();
    await user.clear(within(dialog).getByLabelText('Type DELETE to confirm'));
    await user.type(within(dialog).getByLabelText('Type DELETE to confirm'), 'DELETE');
    await user.click(button);
    expect(onAnswer.mock.calls).toEqual([[true]]);
  });
});
