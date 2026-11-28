import { memo } from 'react';

import { tr } from '../lib/i18n';
interface CategoryFilterProps {
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (category: string) => void;
}

export const CategoryFilter = memo(function CategoryFilter({
  categories,
  selectedCategory,
  onSelectCategory,
}: CategoryFilterProps) {
  return (
    <div className="relative">
      {/* edges fade out via mask, so it works on light and dark backgrounds */}
      <div
        className="overflow-x-auto scrollbar-hide px-4"
        style={{
          scrollBehavior: 'smooth',
          maskImage: 'linear-gradient(90deg, transparent 0, #000 16px, #000 calc(100% - 32px), transparent 100%)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 16px, #000 calc(100% - 32px), transparent 100%)',
        }}
      >
        <div className="flex gap-1.5 min-w-max">
          {['All', ...categories].map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => onSelectCategory(cat)}
                className={`flex-shrink-0 h-8 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors duration-150 ${
                  isActive
                    ? 'bg-gray-900 text-white font-medium'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900'
                }`}
              >
                {cat === 'All' ? tr('Semua') : cat}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
