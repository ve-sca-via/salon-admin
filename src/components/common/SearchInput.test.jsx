import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SearchInput } from './SearchInput';

const Page = ({ onChange }) => {
  const [search, setSearch] = useState('');
  return (
    <>
      <SearchInput label="Search" value={search} onChange={(text) => { onChange(text); setSearch(text); }} />
      <button type="button" onClick={() => setSearch('')}>Clear filters</button>
    </>
  );
};

describe('SearchInput', () => {
  it('reports the trimmed text once, and keeps a space that is still being typed', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Page onChange={onChange} />);
    await user.type(screen.getByLabelText('Search'), 'hair ');
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange).toHaveBeenCalledWith('hair');
    expect(screen.getByLabelText('Search')).toHaveValue('hair ');
  });

  it('clears straight away and keeps the cursor in the box', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Page onChange={onChange} />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    await user.type(screen.getByLabelText('Search'), 'hair');
    await user.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(onChange.mock.calls).toEqual([['']]);
    expect(screen.getByLabelText('Search')).toHaveFocus();
  });

  it('empties when the page clears its filters', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Page onChange={onChange} />);
    await user.type(screen.getByLabelText('Search'), 'hair');
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('hair'));
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Search')).toHaveValue('');
  });
});
