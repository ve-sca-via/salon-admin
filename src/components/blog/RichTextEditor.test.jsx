import { useLayoutEffect } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RichTextEditor from './RichTextEditor';

describe('RichTextEditor', () => {
  // TipTap starts a 1ms timer that destroys an editor whose component has not
  // finished mounting, then makes a new one. On a slow phone the timer fires
  // after the page is drawn but before React's effects. The article must
  // survive the swap.
  it('opens with its content when the first render is slow', async () => {
    let destroyUnmountedEditor;
    const realSetTimeout = globalThis.setTimeout;
    const timer = vi.spyOn(globalThis, 'setTimeout').mockImplementation((run, delay, ...args) => {
      if (delay === 1 && !destroyUnmountedEditor) {
        destroyUnmountedEditor = run;
        return 0;
      }
      return realSetTimeout(run, delay, ...args);
    });
    const SlowPhone = ({ children }) => {
      useLayoutEffect(() => destroyUnmountedEditor(), []);
      return children;
    };

    const { container } = render(
      <SlowPhone>
        <RichTextEditor value="<p>Monsoon hair care</p>" onChange={() => {}} />
      </SlowPhone>
    );

    expect(await screen.findByText('Monsoon hair care')).toBeInTheDocument();
    expect(container.querySelector('.ProseMirror')).not.toBeNull();
    timer.mockRestore();
  });
});
