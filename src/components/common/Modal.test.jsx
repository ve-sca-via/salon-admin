import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ConfirmProvider } from './ConfirmDialog';
import { Modal, ModalCloseButton } from './Modal';

/** A form dialog with a second dialog that can open over it. onClose is inline, as on real pages. */
function Page({ isBusy = false, onClosed = () => {} }) {
  const [isOpen, setIsOpen] = useState(false);
  const [isInnerOpen, setIsInnerOpen] = useState(false);
  const [name, setName] = useState('');
  return (
    <ConfirmProvider>
      <button onClick={() => setIsOpen(true)}>Open</button>
      <Modal
        isOpen={isOpen}
        onClose={() => { setIsOpen(false); onClosed(); }}
        title="Edit product"
        isDirty={name !== ''}
        isBusy={isBusy}
        footer={<ModalCloseButton />}
      >
        <button onClick={() => setIsInnerOpen(true)}>Stock</button>
        <label>Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Brand <input /></label>
      </Modal>
      <Modal isOpen={isInnerOpen} onClose={() => setIsInnerOpen(false)} title="Stock">
        <p>Nothing to fill in</p>
      </Modal>
    </ConfirmProvider>
  );
}

const open = async (props) => {
  const user = userEvent.setup();
  render(<Page {...props} />);
  await user.click(screen.getByRole('button', { name: 'Open' }));
  return user;
};

describe('Modal', () => {
  it('focuses the first field and keeps focus there while typing', async () => {
    const user = await open();
    expect(screen.getByLabelText('Name')).toHaveFocus();
    await user.keyboard('Hair serum');
    expect(screen.getByLabelText('Name')).toHaveValue('Hair serum');
    expect(screen.getByLabelText('Name')).toHaveFocus();
  });

  it('keeps Tab inside the dialog, both ways', async () => {
    const user = await open();
    screen.getByRole('button', { name: 'Cancel' }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('closes on Escape, returns focus and unlocks the page', async () => {
    const user = await open();
    expect(document.body.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('unset');
  });

  it('closes only the top dialog on Escape and keeps the page locked', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Stock' }));
    expect(screen.getByRole('dialog', { name: 'Stock' })).toHaveFocus(); // no field in it
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Stock' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Edit product' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Stock' })).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('asks before throwing away changes', async () => {
    const onClosed = vi.fn();
    const user = await open({ onClosed });
    await user.type(screen.getByLabelText('Name'), 'x');

    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }));
    expect(onClosed).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Name')).toHaveValue('x');

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cannot be closed while busy', async () => {
    const onClosed = vi.fn();
    const user = await open({ isBusy: true, onClosed });
    await user.keyboard('{Escape}');
    await user.click(screen.getByTestId('modal-backdrop'));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    expect(onClosed).not.toHaveBeenCalled();
  });
});
