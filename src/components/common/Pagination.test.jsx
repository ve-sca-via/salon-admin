import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination } from './Pagination';

describe('Pagination', () => {
  it('is a named landmark that moves between pages', async () => {
    const onPageChange = vi.fn();
    render(<Pagination pagination={{ currentPage: 2, pageSize: 10, totalCount: 30 }} onPageChange={onPageChange} />);

    const nav = within(screen.getByRole('navigation', { name: 'Pagination' }));
    expect(nav.getByText('Page 2 of 3')).toBeInTheDocument();
    await userEvent.click(nav.getAllByRole('button', { name: 'Next' })[0]);
    await userEvent.click(nav.getAllByRole('button', { name: 'Previous' })[0]);
    expect(onPageChange.mock.calls).toEqual([[3], [1]]);
  });

  it('stops at the last page and hides for a single page', () => {
    const { rerender } = render(
      <Pagination pagination={{ currentPage: 3, pageSize: 10, totalCount: 30 }} onPageChange={() => {}} />
    );
    screen.getAllByRole('button', { name: 'Next' }).forEach((button) => expect(button).toBeDisabled());

    rerender(<Pagination pagination={{ currentPage: 1, pageSize: 10, totalCount: 10 }} onPageChange={() => {}} />);
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
