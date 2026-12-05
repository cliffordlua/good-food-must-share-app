import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';

export type ActiveView = 'menu' | 'how-it-works' | 'my-orders' | 'kitchen';

interface HeaderProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  bagCount: number;
  onOpenBag: () => void;
}

export function Header({
  activeView,
  onNavigate,
  bagCount,
  onOpenBag,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'menu', label: "Today's Menu" },
    { id: 'how-it-works', label: 'How It Works' },
    { id: 'my-orders', label: 'My Orders' },
    { id: 'kitchen', label: 'Kitchen Studio' },
  ];

  const handleSelectNav = (view: ActiveView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F6F3E9]/95 backdrop-blur-md border-b border-[#D4DCCB]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-6">
        {/* Zone 1: Uploaded Brand Emblem + Editorial Wordmark */}
        <button
          type="button"
          onClick={() => handleSelectNav('menu')}
          className="inline-flex items-center gap-3 whitespace-nowrap shrink-0 text-left cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#536649]"
        >
          <img
            src="/favicon.ico"
            alt=""
            aria-hidden="true"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg object-contain shrink-0"
          />
          <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#292E25]">
            Good Food Must Share
          </span>
        </button>

        {/* Zone 2: 4 Clean Single-Line Navigation Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4E5547]"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#536649] ${
                  isActive
                    ? 'border-[#536649] text-[#292E25] font-semibold'
                    : 'border-transparent hover:text-[#292E25] hover:border-[#A9B49A]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenBag}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#536649]"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              {bagCount > 0 ? `Order Bag (${bagCount})` : 'Order Bag'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-[#D4DCCB] bg-[#FCFBF6] text-[#292E25] hover:bg-[#EAEEDF] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-[#D4DCCB] bg-[#F6F3E9] px-4 py-3 space-y-1"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectNav(item.id)}
                className={`w-full text-left min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#EAEEDF] text-[#292E25] font-semibold'
                    : 'text-[#4E5547] hover:bg-[#EAEEDF]/60 hover:text-[#292E25]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
