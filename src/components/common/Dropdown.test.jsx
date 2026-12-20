import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { Dropdown, DropdownItem, DropdownTrigger } from './Dropdown';

const onEdit = vi.fn();
const setup = () => {
  onEdit.mockClear();
  render(
    <Dropdown trigger={<DropdownTrigger label="Actions for Glow Studio" />}>
      <DropdownItem label="Edit" onClick={onEdit} />
      <DropdownItem label="Sending" onClick={() => {}} disabled />
      <DropdownItem label="Delete" onClick={() => {}} />
    </Dropdown>
  );
  return { user: userEvent.setup(), trigger: screen.getByRole('button', { name: 'Actions for Glow Studio' }) };
};
const item = (name) => screen.getByRole('menuitem', { name });

describe('Dropdown', () => {
  it('opens from the keyboard and moves with the arrow keys, skipping disabled items', async () => {
    const { user, trigger } = setup();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    trigger.focus();
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(item('Edit')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Delete')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Edit')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(item('Delete')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item('Edit')).toHaveFocus();
    await user.keyboard('{End}');
    expect(item('Delete')).toHaveFocus();
  });

  it('closes on Escape and returns focus', async () => {
    const { user, trigger } = setup();
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  // Where focus lands next is checked in a real browser (tests/responsive/check.mjs).
  it('closes on Tab', async () => {
    const { user, trigger } = setup();
    await user.click(trigger);
    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('runs the item once, closes and returns focus', async () => {
    const { user, trigger } = setup();
    await user.click(trigger);
    await user.click(item('Edit'));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
