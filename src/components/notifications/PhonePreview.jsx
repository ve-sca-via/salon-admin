import { SAMPLE, personalise } from './notificationText';

/**
 * Approximate Android notification banner, so the admin sees roughly what a
 * customer will see. Personalisation tokens are filled with sample values.
 * Android truncates around these lengths; the real cut depends on the phone.
 */
export function PhonePreview({ title, body, imageUrl }) {
  const shownTitle = personalise(title) || 'Notification title';
  const shownBody = personalise(body) || 'Your message appears here.';

  return (
    <div className="mx-auto w-full max-w-[300px]">
      <div className="rounded-[2rem] border-[6px] border-gray-800 bg-gradient-to-b from-gray-700 to-gray-900 p-3 pb-10 shadow-lg">
        <div className="mb-3 flex justify-between px-2 text-[10px] text-gray-300">
          <span>9:41</span>
          <span>▲ ● ▮</span>
        </div>

        <div className="rounded-2xl bg-white/95 p-3 shadow" data-testid="phone-preview">
          <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-[8px] font-bold text-white">
              L
            </span>
            <span>Lubist</span>
            <span>·</span>
            <span>now</span>
          </div>
          <div className="mt-1.5 flex gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-gray-900">{shownTitle}</p>
              <p className="line-clamp-3 text-[12px] leading-snug text-gray-700">{shownBody}</p>
            </div>
            {imageUrl ? (
              <img alt="" className="h-10 w-10 flex-shrink-0 rounded-md object-cover" src={imageUrl} />
            ) : null}
          </div>
        </div>
      </div>
      <p className="mt-2 text-center text-xs text-gray-400">
        Preview with sample values: {'{first_name}'} → {SAMPLE.first_name}, {'{city}'} → {SAMPLE.city}
      </p>
    </div>
  );
}
