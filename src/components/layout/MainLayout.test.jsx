import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Route, Routes } from 'react-router-dom';

import { answerConfirm } from '../../test/confirm';
import { renderPage } from '../../test/renderPage';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { salonApi } from '../../services/api/salonApi';
import { MainLayout } from './MainLayout';
import { NAV_GROUPS } from './navItems';

let features;
vi.mock('../../hooks/useFeatures', () => ({ useFeatures: () => features }));
vi.mock('../../store/store', () => ({ persistor: { purge: vi.fn() } }));

const Editor = ({ unsaved }) => {
  useUnsavedChanges(unsaved);
  return (
    <>
      <h1>Editor</h1>
      <Link to="/blog">Back to Blog</Link>
      <a href="https://example.com/x" onClick={(e) => e.preventDefault()}>Elsewhere</a>
    </>
  );
};

const show = (unsaved, route = '/blog/new') =>
  renderPage(
    <Routes>
      <Route element={<MainLayout />}>
        <Route path="/blog/new" element={<Editor unsaved={unsaved} />} />
        <Route path="*" element={<h1>Other page</h1>} />
      </Route>
    </Routes>,
    [salonApi],
    { route }
  );

beforeEach(() => {
  features = { isEnabled: () => true, isInternalOnly: () => false, isInternal: true };
});

describe('leaving with unsaved changes', () => {
  it('asks before following a link, and Stay keeps the page', async () => {
    const user = userEvent.setup();
    show(true);
    await user.click(screen.getByRole('link', { name: 'Back to Blog' }));
    await answerConfirm(user, 'Leave without saving?', 'Stay');
    expect(screen.getByRole('heading', { name: 'Editor' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Salons' }));
    await answerConfirm(user, 'Leave without saving?', 'Leave page');
    expect(await screen.findByRole('heading', { name: 'Other page' })).toBeInTheDocument();
  });

  it('does not ask when there is nothing to lose, or for links to other sites', async () => {
    const user = userEvent.setup();
    const { unmount } = show(false);
    await user.click(screen.getByRole('link', { name: 'Back to Blog' }));
    expect(screen.getByRole('heading', { name: 'Other page' })).toBeInTheDocument();
    unmount();

    show(true);
    await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('navigation', () => {
  it('shows where you are as plain text; the page title is the only h1', () => {
    show(false, '/salons/1');
    const banner = within(screen.getByRole('banner'));
    expect(banner.getByText(/Operations ›/)).toHaveTextContent('Operations › Salons');
    expect(banner.queryByRole('heading')).toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Salons' })).toHaveAttribute('aria-current', 'page');
  });

  it('hides gated screens, and keeps every other one', () => {
    features = { isEnabled: () => false, isInternalOnly: () => false, isInternal: false };
    show(false);
    for (const name of ['Blog', 'Notifications', 'Feature Flags']) {
      expect(screen.queryByRole('link', { name })).toBeNull();
    }
    const open = NAV_GROUPS.flatMap((g) => g.items).filter((i) => !i.feature && !i.internalOnly);
    for (const item of open) expect(screen.getByRole('link', { name: item.label })).toHaveAttribute('href', item.path);
  });

  it('closes the account menu on Escape', async () => {
    const user = userEvent.setup();
    show(false);
    await user.click(screen.getByRole('button', { name: /^Account/ }));
    expect(screen.getByText('Logout')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByText('Logout')).toBeNull();
    expect(screen.getByRole('button', { name: /^Account/ })).toHaveFocus();
  });
});
