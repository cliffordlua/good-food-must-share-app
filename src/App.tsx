import { onAuthStateChanged, type User } from 'firebase/auth';
import { Clock, MapPin, ShoppingBag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { DishCard } from './components/DishCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActiveView } from './components/Header';
import { HowItWorksSection } from './components/HowItWorksSection';
import { KitchenDashboard } from './components/KitchenDashboard';
import { OrderConfirmationView } from './components/OrderConfirmationView';
import { auth } from './lib/firebase';
import { formatSgdFromCents } from './lib/formatters';
import { subscribeKitchenProfile, subscribePublishedDishes } from './lib/kitchenService';
import { DEFAULT_KITCHEN_PROFILE, HERO_KITCHEN_IMAGE, PREVIEW_ONLY_DISHES } from './lib/seedData';
import {
  DISH_CATEGORIES,
  type CartItem,
  type CustomerReceipt,
  type Dish,
  type DishCategory,
  type KitchenProfile,
} from './types/kitchen';

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('menu');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [publishedDishes, setPublishedDishes] = useState<Dish[]>([]);
  const [dishesLoading, setDishesLoading] = useState(true);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [kitchenProfile, setKitchenProfile] = useState<KitchenProfile>(DEFAULT_KITCHEN_PROFILE);

  const [selectedCategory, setSelectedCategory] = useState<'All' | DishCategory>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [receipts, setReceipts] = useState<CustomerReceipt[]>([]);
  const [latestReceipt, setLatestReceipt] = useState<CustomerReceipt | null>(null);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    const unsubDishes = subscribePublishedDishes(
      (list) => {
        setPublishedDishes(list);
        setDishesLoading(false);
        setMenuError(null);
      },
      (err) => {
        setMenuError(err.message);
        setDishesLoading(false);
      },
    );

    const unsubProfile = subscribeKitchenProfile((profile) => {
      setKitchenProfile(profile);
    });

    return () => {
      unsubDishes();
      unsubProfile();
    };
  }, []);

  const isPreviewMode = !dishesLoading && publishedDishes.length === 0;
  const visibleDishes = isPreviewMode ? PREVIEW_ONLY_DISHES : publishedDishes;

  const filteredDishes = useMemo(() => {
    if (selectedCategory === 'All') return visibleDishes;
    return visibleDishes.filter((d) => d.category === selectedCategory);
  }, [visibleDishes, selectedCategory]);

  const bagCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const bagSubtotalCents = useMemo(
    () => cart.reduce((sum, item) => sum + item.dish.priceCents * item.quantity, 0),
    [cart],
  );

  const handleAddToBag = (dish: Dish, quantity: number) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.dish.id === dish.id);
      if (existing) {
        const capped = Math.min(dish.remainingPortions, existing.quantity + quantity);
        return prev.map((i) => (i.dish.id === dish.id ? { dish, quantity: capped } : i));
      }
      return [...prev, { dish, quantity: Math.min(dish.remainingPortions, quantity) }];
    });
  };

  const handleUpdateCartQuantity = (dishId: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.dish.id !== dishId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => {
        if (i.dish.id !== dishId) return i;
        const fresh = publishedDishes.find((d) => d.id === dishId) ?? i.dish;
        return {
          dish: fresh,
          quantity: Math.min(nextQty, Math.max(1, fresh.remainingPortions)),
        };
      }),
    );
  };

  const handleRemoveFromCart = (dishId: string) => {
    setCart((prev) => prev.filter((i) => i.dish.id !== dishId));
  };

  const handleOrderSuccess = (receipt: CustomerReceipt) => {
    setCart([]);
    setBagOpen(false);
    setLatestReceipt(receipt);
    setReceipts((prev) => [receipt, ...prev]);
    setActiveView('my-orders');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToMenuGrid = () => {
    const el = document.getElementById('todays-menu-grid');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F6F3E9] text-[#292E25]">
        <Header
          activeView={activeView}
          onNavigate={(view) => {
            setActiveView(view);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          bagCount={bagCount}
          onOpenBag={() => setBagOpen(true)}
        />

        <main className="flex-1">
          {activeView === 'menu' && (
            <>
              {/* Hero Editorial Split */}
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-12 sm:pb-16">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-5 py-2">
                    <div>
                      <span className="inline-block px-3 py-1 rounded-md bg-[#EAEEDF] text-xs sm:text-sm font-medium text-[#3F4E37]">
                        {kitchenProfile.neighbourhood} · Cooked by {kitchenProfile.cookName}
                      </span>
                    </div>

                    <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#292E25] leading-[1.08] text-balance max-w-xl">
                      Good food brings people together.
                    </h1>

                    <p className="text-base text-[#4E5547] leading-relaxed max-w-xl">
                      {kitchenProfile.kitchenNote}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#4E5547] pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#536649]" aria-hidden="true" />
                        {kitchenProfile.defaultCollectionWindow}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[#536649]" aria-hidden="true" />
                        {kitchenProfile.defaultCollectionLocation}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={scrollToMenuGrid}
                        className="min-h-[48px] px-6 py-3 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-semibold hover:bg-[#44543C] active:scale-[0.98] transition-all cursor-pointer"
                      >
                        Browse Today’s Menu
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('how-it-works')}
                        className="min-h-[48px] px-5 py-3 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-sm font-medium text-[#292E25] hover:bg-[#EAEEDF] transition-colors cursor-pointer"
                      >
                        How Collection Works
                      </button>
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="rounded-3xl overflow-hidden border border-[#D4DCCB] bg-[#EAEEDF] aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[380px]">
                      <img
                        src={HERO_KITCHEN_IMAGE}
                        alt="Edward's home kitchen table set with freshly cooked Peranakan claypot curry, braised pork, and pandan leaves"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Today's Menu Collection Grid */}
              <section
                id="todays-menu-grid"
                className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20 space-y-8 border-t border-[#D4DCCB] pt-10 sm:pt-14"
              >
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292E25]">
                      Today’s Kitchen Menu
                    </h2>
                    <p className="text-sm text-[#5E6656]">
                      Portions update live as neighbours reserve. Prices in Singapore Dollars (SGD).
                    </p>
                  </div>

                  {/* Interactive Category Segmented Filter */}
                  <div
                    role="tablist"
                    aria-label="Filter dishes by category"
                    className="flex items-center gap-1 p-1 bg-[#EAEEDF] border border-[#D4DCCB] rounded-xl overflow-x-auto max-w-full"
                  >
                    {(['All', ...DISH_CATEGORIES] as const).map((cat) => {
                      const active = selectedCategory === cat;
                      return (
                        <button
                          key={cat}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedCategory(cat)}
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FCFBF6] text-[#292E25] font-semibold'
                              : 'text-[#4E5547] hover:text-[#292E25]'
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isPreviewMode && (
                  <div className="rounded-2xl bg-[#EAEEDF] border border-[#C9D2BE] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-[#292E25]">
                        Sample Neighbourhood Menu Preview
                      </p>
                      <p className="text-xs text-[#4E5547]">
                        Edward has not opened today’s live batch yet. If you are Edward, open Kitchen Studio to publish these sample dishes or draft today’s menu with Gemini.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveView('kitchen')}
                      className="min-h-[44px] px-4 py-2 rounded-xl bg-[#292E25] text-[#F6F3E9] text-xs font-semibold whitespace-nowrap shrink-0 hover:bg-[#3A4035] transition-colors cursor-pointer"
                    >
                      Open Kitchen Studio
                    </button>
                  </div>
                )}

                {menuError && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
                  >
                    {menuError}
                  </div>
                )}

                {dishesLoading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl overflow-hidden animate-pulse"
                      >
                        <div className="aspect-[4/3] bg-[#EAEEDF]" />
                        <div className="p-6 space-y-3">
                          <div className="h-3 w-1/3 bg-[#EAEEDF] rounded" />
                          <div className="h-6 w-3/4 bg-[#EAEEDF] rounded" />
                          <div className="h-12 w-full bg-[#EAEEDF] rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredDishes.length === 0 ? (
                  <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-10 text-center space-y-2">
                    <p className="font-display text-lg font-semibold text-[#292E25]">
                      No dishes in {selectedCategory} today
                    </p>
                    <p className="text-sm text-[#5E6656]">
                      Try selecting another category to see what else Edward is cooking.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                    {filteredDishes.map((dish) => {
                      const inBag = cart.find((c) => c.dish.id === dish.id)?.quantity ?? 0;
                      return (
                        <DishCard
                          key={dish.id}
                          dish={dish}
                          inBagQuantity={inBag}
                          isPreviewOnly={isPreviewMode}
                          onAddToBag={handleAddToBag}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {activeView === 'how-it-works' && (
            <HowItWorksSection
              kitchenProfile={kitchenProfile}
              onBrowseMenu={() => setActiveView('menu')}
            />
          )}

          {activeView === 'my-orders' && (
            <OrderConfirmationView
              receipts={receipts}
              latestReceipt={latestReceipt}
              onBackToMenu={() => setActiveView('menu')}
            />
          )}

          {activeView === 'kitchen' && (
            <KitchenDashboard
              user={user}
              authReady={authReady}
              kitchenProfile={kitchenProfile}
            />
          )}
        </main>

        {/* Mobile Sticky Bag Bar when items in bag (compact <= 56px, total sticky <= 15% mobile height) */}
        {activeView === 'menu' && bagCount > 0 && !bagOpen && (
          <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 px-4 py-2.5 bg-[#F6F3E9]/95 backdrop-blur-md border-t border-[#D4DCCB]">
            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#536649] text-[#F6F3E9] flex items-center justify-between text-sm font-semibold cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                <span>View Order Bag ({bagCount})</span>
              </span>
              <span className="tabular-nums">{formatSgdFromCents(bagSubtotalCents)}</span>
            </button>
          </div>
        )}

        <footer className="border-t border-[#D4DCCB] bg-[#EAEEDF]/75 mt-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 flex flex-col sm:flex-row sm:items-center justify-between gap-5 text-xs text-[#4E5547]">
            <div className="flex items-center gap-3.5">
              <img
                src="/favicon.ico"
                alt="Good Food Must Share logo"
                className="w-12 h-12 rounded-xl object-contain shrink-0"
              />
              <div className="space-y-0.5">
                <p className="font-display text-sm font-semibold text-[#292E25]">
                  Good Food Must Share
                </p>
                <p>Good food brings people together · {kitchenProfile.neighbourhood}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-5 font-medium">
              <button
                type="button"
                onClick={() => setActiveView('menu')}
                className="hover:text-[#536649] transition-colors cursor-pointer"
              >
                Today’s Menu
              </button>
              <button
                type="button"
                onClick={() => setActiveView('how-it-works')}
                className="hover:text-[#536649] transition-colors cursor-pointer"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => setActiveView('my-orders')}
                className="hover:text-[#536649] transition-colors cursor-pointer"
              >
                My Orders
              </button>
              <button
                type="button"
                onClick={() => setActiveView('kitchen')}
                className="hover:text-[#536649] transition-colors cursor-pointer"
              >
                Kitchen Studio
              </button>
            </div>
          </div>
        </footer>

        <CartDrawer
          isOpen={bagOpen}
          items={cart}
          liveDishes={publishedDishes}
          onClose={() => setBagOpen(false)}
          onUpdateQuantity={handleUpdateCartQuantity}
          onRemoveItem={handleRemoveFromCart}
          onOrderSuccess={handleOrderSuccess}
        />
      </div>
    </ErrorBoundary>
  );
}
