import { useState } from 'react';
import { GripVertical } from 'lucide-react';

const ARROW =
  'w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded border border-gray-200 text-gray-500 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed';

/**
 * An ordered list the admin rearranges: drag a row with the mouse, or use the
 * arrows (keyboard and touch, where HTML drag-and-drop doesn't work).
 * `onReorder` gets the items in their new order. The new order shows straight
 * away and gives way to `items` when the caller passes a new array, or snaps
 * back if `onReorder` returns a promise that rejects.
 */
export const SortableList = ({ items, getKey, getLabel, onReorder, disabled = false, renderItem }) => {
  const [shown, setShown] = useState({ source: items, order: items });
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  if (shown.source !== items) setShown({ source: items, order: items });
  const order = shown.order;

  const move = (from, to) => {
    if (from === null || to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setShown({ source: items, order: next });
    Promise.resolve(onReorder(next)).catch(() => setShown({ source: items, order: items }));
  };

  const endDrag = () => {
    setDragging(null);
    setOver(null);
  };

  return (
    <ul className="divide-y divide-gray-100">
      {order.map((item, index) => (
        <li
          key={getKey(item)}
          draggable={!disabled}
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', getLabel(item)); // Firefox won't start a drag without data
            setDragging(index);
          }}
          onDragOver={(e) => {
            if (dragging === null) return;
            e.preventDefault();
            setOver(index);
          }}
          onDrop={(e) => {
            e.preventDefault();
            move(dragging, index);
            endDrag();
          }}
          onDragEnd={endDrag}
          className={`flex items-center gap-x-3 py-3 first:pt-0 last:pb-0 lg:gap-4 lg:p-4 ${
            dragging === index ? 'opacity-50' : ''
          } ${over === index && dragging !== index ? 'bg-orange-50' : ''}`}
        >
          <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-gray-300 max-lg:hidden" aria-hidden />
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => move(index, index - 1)}
              disabled={disabled || index === 0}
              className={ARROW}
              aria-label={`Move ${getLabel(item)} up`}
              title="Move up"
            >
              ▲
            </button>
            <button
              type="button"
              onClick={() => move(index, index + 1)}
              disabled={disabled || index === order.length - 1}
              className={ARROW}
              aria-label={`Move ${getLabel(item)} down`}
              title="Move down"
            >
              ▼
            </button>
          </div>
          {renderItem(item)}
        </li>
      ))}
    </ul>
  );
};
