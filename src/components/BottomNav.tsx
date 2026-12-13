import { BarChart3, Package, Settings, ShoppingBag } from 'lucide-react';

export type AppTab = 'pos' | 'products' | 'bookkeeping' | 'settings';

interface BottomNavProps {
  activeTab: AppTab;
  onSelect: (tab: AppTab) => void;
  lowStockCount: number;
}

const NAV_ITEMS: Array<{ id: AppTab; label: string; Icon: typeof ShoppingBag }> = [
  { id: 'pos', label: 'Kasir', Icon: ShoppingBag },
  { id: 'products', label: 'Produk', Icon: Package },
  { id: 'bookkeeping', label: 'Pembukuan', Icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', Icon: Settings },
];

export function BottomNav({ activeTab, onSelect, lowStockCount }: BottomNavProps) {
  return (
    <nav
      aria-label="Navigasi Utama"
      className="fixed bottom-0 left-0 right-0 z-30 mx-auto max-w-md border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                active
                  ? 'text-teal-700'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-10 rounded-full bg-teal-600" />
              )}
              <div className="relative">
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                {id === 'products' && lowStockCount > 0 && (
                  <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">
                    {lowStockCount}
                  </span>
                )}
              </div>
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
