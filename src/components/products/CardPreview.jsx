import { formatINR } from '../../utils/format';

/**
 * Roughly how the product card looks in the shop (web product-card.tsx), so an
 * admin sees the badge in place while typing it. Colours are the shop's.
 */
export const CardPreview = ({ name, brand, category, image, badge, price, discountPrice }) => {
  const mrp = Number(price) || 0;
  const sale = Number(discountPrice) || 0;
  const onSale = sale > 0 && sale < mrp;
  const percent = onSale ? Math.round(((mrp - sale) / mrp) * 100) : 0;

  return (
    <figure className="w-40 shrink-0" aria-label="Shop card preview">
      <div className="relative aspect-square overflow-hidden rounded-xl bg-[#f6f4f1]">
        {image ? (
          <img src={image} alt="" className="h-full w-full object-contain p-[8%]" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-4xl text-gray-300" aria-hidden>
            {(name || '?').charAt(0)}
          </span>
        )}
        {badge && (
          <span className="absolute left-2 top-2 rounded-full bg-[#1a1a1a] px-2 py-0.5 text-[10px] font-semibold text-white">
            {badge}
          </span>
        )}
      </div>
      <figcaption className="pt-2">
        <p className="truncate text-[11px] font-medium uppercase tracking-wide text-[#6b6b6b]">{brand || category}</p>
        <p className="line-clamp-2 text-[13px] leading-snug text-[#1a1a1a]">{name || 'Product name'}</p>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-[15px] font-bold text-[#1a1a1a]">{formatINR(onSale ? sale : mrp)}</span>
          {onSale && <span className="text-xs text-gray-400 line-through">{formatINR(mrp)}</span>}
          {percent > 0 && <span className="text-xs font-semibold text-[#0f7a3d]">{percent}% off</span>}
        </p>
      </figcaption>
    </figure>
  );
};
