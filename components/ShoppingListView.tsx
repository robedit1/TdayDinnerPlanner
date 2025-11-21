import React from 'react';
import { ShoppingItem } from '../types';
import { ShoppingBasket, CheckCircle2 } from 'lucide-react';

interface ShoppingListViewProps {
  items: ShoppingItem[];
}

export const ShoppingListView: React.FC<ShoppingListViewProps> = ({ items }) => {
  if (items.length === 0) return <div className="text-stone-500 italic">List empty. Add recipes first.</div>;

  // Group by section
  const grouped: Record<string, ShoppingItem[]> = {};
  items.forEach(item => {
    const section = item.section || 'Other';
    if (!grouped[section]) grouped[section] = [];
    grouped[section].push(item);
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {Object.entries(grouped).map(([section, sectionItems]) => (
        <div key={section} className="bg-white rounded-lg shadow-sm border border-stone-200 overflow-hidden">
          <div className="bg-stone-100 px-4 py-2 border-b border-stone-200 flex items-center gap-2">
            <ShoppingBasket size={16} className="text-autumn-600" />
            <h3 className="font-bold text-stone-700 uppercase tracking-wider text-sm">{section}</h3>
          </div>
          <ul className="divide-y divide-stone-100">
            {sectionItems.map((item, idx) => (
              <li key={idx} className="px-4 py-3 hover:bg-stone-50 flex items-start justify-between group">
                <div>
                  <div className="font-medium text-stone-800">
                    {item.amount} {item.unit} <span className="text-stone-900 font-bold">{item.name}</span>
                  </div>
                  <div className="text-xs text-stone-400 mt-0.5">
                    Used in: {item.usedInRecipes.join(', ')}
                  </div>
                </div>
                <input type="checkbox" className="mt-1 rounded border-stone-300 text-autumn-600 focus:ring-autumn-500 h-4 w-4 cursor-pointer" />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};
