/**
 * Shop.jsx - what shoppers see on the shop page, apart from banners (Banners
 * page, "Shop page" placement) and advertised coupons (Coupons, "Show in shop").
 */

import { ExternalLink } from 'lucide-react';
import { PageHeader } from '../components/common/PageHeader';
import { Button } from '../components/common/Button';
import { ShopCategories } from '../components/shop/ShopCategories';
import { ShopCollections } from '../components/shop/ShopCollections';
import { useUrlFilters } from '../hooks/useUrlFilters';

const FRONTEND_URL = import.meta.env.VITE_FRONTEND_URL || 'http://localhost:3000';

const TABS = [
  { id: 'categories', label: 'Categories' },
  { id: 'collections', label: 'Collections' },
];
const FILTERS = { tab: (value) => TABS.some((t) => t.id === value) };

const Shop = () => {
  const [{ tab }, setFilters] = useUrlFilters(FILTERS);
  const active = tab || 'categories';

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        title="Shop"
        subtitle="Category tiles, product rows and flash deals on the shop page."
        actions={
          <Button
            variant="outline"
            onClick={() => window.open(`${FRONTEND_URL}/products`, '_blank', 'noopener,noreferrer')}
          >
            <ExternalLink className="mr-2 h-4 w-4" aria-hidden />
            Preview shop
          </Button>
        }
      />

      <div className="border-b border-gray-200">
        <nav className="flex gap-4 lg:gap-6" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active === t.id}
              onClick={() => setFilters({ tab: t.id === 'categories' ? '' : t.id })}
              className={`border-b-2 pb-3 text-sm font-medium transition-colors max-lg:px-2 max-lg:pt-2 ${
                active === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {active === 'categories' ? <ShopCategories /> : <ShopCollections />}
    </div>
  );
};

export default Shop;
