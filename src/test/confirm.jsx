import { screen, within } from '@testing-library/react';
import { ConfirmProvider } from '../components/common/ConfirmDialog';

/** Wrap a page the way App.jsx does, so useConfirm() has its dialog. */
export const withConfirm = (ui) => <ConfirmProvider>{ui}</ConfirmProvider>;

/** Wait for the confirmation with this title, and return queries inside it. */
export const confirmDialog = async (title) => {
  const dialog = await screen.findByRole('dialog', { name: title });
  return { dialog, ...within(dialog) };
};

/** Wait for the confirmation with this title and press one of its buttons. */
export const answerConfirm = async (user, title, button) => {
  const { dialog, getByRole } = await confirmDialog(title);
  await user.click(getByRole('button', { name: button }));
  return dialog;
};
