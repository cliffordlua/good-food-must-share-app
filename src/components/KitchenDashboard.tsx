import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  ClipboardList,
  Lock,
  LogOut,
  Minus,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { auth, db, googleProvider } from '../lib/firebase';
import { formatSgdFromCents, formatTimestamp, isSafeImageUrl } from '../lib/formatters';
import {
  deleteDish,
  saveKitchenProfile,
  seedDemoKitchen,
  subscribeAllDishesAdmin,
  subscribeOrdersAdmin,
  updateDishStockAndPublish,
  updateOrderStatus,
  verifyAdminSession,
} from '../lib/kitchenService';
import type { Dish, KitchenProfile, Order, OrderStatus } from '../types/kitchen';
import { DishEditorForm } from './DishEditorForm';
import { GeminiMenuAssistant } from './GeminiMenuAssistant';

type DashboardTab = 'assistant' | 'menu' | 'orders' | 'settings';

interface KitchenDashboardProps {
  user: User | null;
  authReady: boolean;
  kitchenProfile: KitchenProfile;
}

const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  ready: 'Ready for Pickup',
  collected: 'Collected',
  cancelled: 'Cancelled',
};

const ORDER_STATUS_BADGE_CLASS: Record<OrderStatus, string> = {
  confirmed: 'bg-[#EAEEDF] text-[#3F4E37]',
  preparing: 'bg-[#F4EFE0] text-[#5E4D22]',
  ready: 'bg-[#536649]/15 text-[#3F4E37]',
  collected: 'bg-[#E5EAE0] text-[#292E25]',
  cancelled: 'bg-[#F4E8E4] text-[#8A4533]',
};

export function KitchenDashboard({
  user,
  authReady,
  kitchenProfile,
}: KitchenDashboardProps) {
  const [adminStatus, setAdminStatus] = useState<'idle' | 'verifying' | 'authorized' | 'denied'>('idle');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>('menu');
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [dataError, setDataError] = useState<string | null>(null);

  const [showDishForm, setShowDishForm] = useState(false);
  const [editingDish, setEditingDish] = useState<Dish | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [restoreStockOnCancel, setRestoreStockOnCancel] = useState(true);

  const [profileForm, setProfileForm] = useState<KitchenProfile>(kitchenProfile);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setProfileForm(kitchenProfile);
  }, [kitchenProfile]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setAdminStatus('idle');
      setDishes([]);
      setOrders([]);
      return;
    }

    let cancelled = false;
    setAdminStatus('verifying');
    setAuthError(null);

    user
      .getIdToken()
      .then((token) => verifyAdminSession(token))
      .then(async (res) => {
        if (cancelled) return;
        if (!res.authorized) {
          setAdminStatus('denied');
          setAuthError('This account is not authorised for Kitchen Studio.');
          return;
        }
        try {
          const adminDoc = await getDoc(doc(db, 'admins', user.uid));
          if (cancelled) return;
          if (!adminDoc.exists()) {
            setAdminStatus('denied');
            setAuthError(
              `Server sign-in verified, but Firestore admin record admins/${user.uid} is not present yet. Create document admins/${user.uid} in Firebase Console to enable dashboard database access.`,
            );
            return;
          }
          setAdminStatus('authorized');
        } catch {
          if (cancelled) return;
          setAdminStatus('denied');
          setAuthError(
            `Unable to verify Firestore admin permissions for admins/${user.uid}. Ensure this UID exists in the admins collection.`,
          );
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setAdminStatus('denied');
        setAuthError(err instanceof Error ? err.message : 'Unable to verify kitchen access.');
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  useEffect(() => {
    if (adminStatus !== 'authorized' || !user) return;

    const unsubDishes = subscribeAllDishesAdmin(
      (list) => {
        setDishes(list);
        setDataError(null);
      },
      (err) => setDataError(err.message),
    );

    const unsubOrders = subscribeOrdersAdmin(
      (list) => {
        setOrders(list);
        setDataError(null);
      },
      (err) => setDataError(err.message),
    );

    return () => {
      unsubDishes();
      unsubOrders();
    };
  }, [adminStatus, user]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSeedDemo = async () => {
    if (!user) return;
    setSeeding(true);
    setDataError(null);
    try {
      await seedDemoKitchen(user.uid);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to load sample dishes.');
    } finally {
      setSeeding(false);
    }
  };

  const handleAdjustStock = async (dish: Dish, delta: number) => {
    const nextRemaining = Math.max(0, Math.min(dish.totalPortions, dish.remainingPortions + delta));
    if (nextRemaining === dish.remainingPortions) return;
    try {
      await updateDishStockAndPublish(dish.id, { remainingPortions: nextRemaining });
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to update stock.');
    }
  };

  const handleTogglePublish = async (dish: Dish) => {
    const nextPublished = !dish.published;
    if (nextPublished && (dish.priceCents < 100 || !dish.collectionWindow || !dish.collectionLocation)) {
      setEditingDish(dish);
      setShowDishForm(true);
      setDataError('Please confirm SGD price and collection details before publishing.');
      return;
    }
    try {
      await updateDishStockAndPublish(dish.id, {
        published: nextPublished,
        aiConfirmedByCook: nextPublished ? true : dish.aiConfirmedByCook,
      });
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to change publish state.');
    }
  };

  const handleDeleteDish = async (dishId: string) => {
    try {
      await deleteDish(dishId);
      setConfirmDeleteId(null);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to delete dish.');
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileSavedMsg(null);
    try {
      await saveKitchenProfile(profileForm);
      setProfileSavedMsg('Kitchen collection defaults updated.');
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Failed to update kitchen defaults.');
    } finally {
      setProfileSaving(false);
    }
  };

  const prepSummary = useMemo(() => {
    const activeOrders = orders.filter((o) =>
      o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready',
    );
    const byDish = new Map<
      string,
      {
        dishName: string;
        totalQty: number;
        totalCents: number;
        slots: Map<string, number>;
      }
    >();

    for (const order of activeOrders) {
      const existing = byDish.get(order.dishId) ?? {
        dishName: order.dishName,
        totalQty: 0,
        totalCents: 0,
        slots: new Map<string, number>(),
      };
      existing.totalQty += order.quantity;
      existing.totalCents += order.totalCents;
      const slotKey = `${order.collectionWindow} · ${order.collectionLocation}`;
      existing.slots.set(slotKey, (existing.slots.get(slotKey) ?? 0) + order.quantity);
      byDish.set(order.dishId, existing);
    }

    return Array.from(byDish.entries()).map(([dishId, data]) => ({
      dishId,
      dishName: data.dishName,
      totalQty: data.totalQty,
      totalCents: data.totalCents,
      slots: Array.from(data.slots.entries()),
    }));
  }, [orders]);

  const metrics = useMemo(() => {
    const publishedCount = dishes.filter((d) => d.published).length;
    const totalAvailable = dishes
      .filter((d) => d.published)
      .reduce((sum, d) => sum + d.remainingPortions, 0);
    const activeOrders = orders.filter(
      (o) => o.status === 'confirmed' || o.status === 'preparing' || o.status === 'ready',
    );
    const portionsToPrep = activeOrders.reduce((sum, o) => sum + o.quantity, 0);
    return {
      publishedCount,
      totalAvailable,
      activeOrderCount: activeOrders.length,
      portionsToPrep,
    };
  }, [dishes, orders]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const settingsInputClass =
    'w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] focus:outline-none focus:border-[#536649]';

  if (!authReady || adminStatus === 'verifying') {
    return (
      <section className="max-w-xl mx-auto px-4 py-16 text-center space-y-3">
        <p className="font-display text-2xl font-semibold text-[#292E25]">
          Checking Edward’s Kitchen access...
        </p>
        <p className="text-sm text-[#5E6656]">
          Verifying your authenticated session with the server.
        </p>
      </section>
    );
  }

  if (!user || adminStatus !== 'authorized') {
    return (
      <section className="max-w-lg mx-auto px-4 sm:px-6 py-14">
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-8 sm:p-10 space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#3F4E37]">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Private Kitchen Studio</span>
              </div>
              <img
                src="/favicon.ico"
                alt="Good Food Must Share"
                className="w-12 h-12 rounded-xl object-contain shrink-0"
              />
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292E25]">
              Edward’s Kitchen Dashboard
            </h2>
            <p className="text-sm text-[#4E5547] leading-relaxed">
              Sign in with Edward’s verified Google account to draft menu items from WhatsApp announcements with Gemini, manage portions, and track neighbour collection orders.
            </p>
          </div>

          {authError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
            >
              {authError}
            </div>
          )}

          {user ? (
            <div className="space-y-3">
              <p className="text-xs text-[#5E6656]">
                Signed in as <span className="font-semibold text-[#292E25]">{user.email}</span>
              </p>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C9D2BE] bg-[#F6F3E9] text-sm font-medium text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
              >
                Sign out and switch Google account
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={signingIn}
              onClick={handleGoogleSignIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-semibold hover:bg-[#44543C] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {signingIn ? 'Opening Google Sign-In...' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D4DCCB] pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#5E6656]">
            Kitchen Studio · Signed in as {user.email}
          </p>
          <h1 className="font-display text-3xl font-semibold text-[#292E25]">
            Edward’s Kitchen Operations
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {dishes.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDemo}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-[#536649] text-[#536649] bg-[#FCFBF6] text-sm font-medium hover:bg-[#EAEEDF] disabled:opacity-50 cursor-pointer"
            >
              {seeding ? 'Loading Sample Dishes...' : 'Load Sample Menu (5 Dishes)'}
            </button>
          )}

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-sm font-medium text-[#4E5547] hover:text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* 4-Column Operational Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#5E6656]">Published Dishes</p>
          <p className="font-display text-3xl font-semibold text-[#292E25] tabular-nums">
            {metrics.publishedCount}
          </p>
        </div>
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#5E6656]">Portions Left Today</p>
          <p className="font-display text-3xl font-semibold text-[#536649] tabular-nums">
            {metrics.totalAvailable}
          </p>
        </div>
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#5E6656]">Active Orders</p>
          <p className="font-display text-3xl font-semibold text-[#292E25] tabular-nums">
            {metrics.activeOrderCount}
          </p>
        </div>
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 space-y-1">
          <p className="text-xs font-medium text-[#5E6656]">Portions to Prep</p>
          <p className="font-display text-3xl font-semibold text-[#536649] tabular-nums">
            {metrics.portionsToPrep}
          </p>
        </div>
      </div>

      {dataError && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
        >
          {dataError}
        </div>
      )}

      {/* Segmented Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EAEEDF] border border-[#D4DCCB] rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('menu')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'menu'
              ? 'bg-[#FCFBF6] text-[#292E25] font-semibold'
              : 'text-[#4E5547] hover:text-[#292E25]'
          }`}
        >
          <UtensilsCrossed className="w-4 h-4" aria-hidden="true" />
          <span>Menu & Stock ({dishes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'assistant'
              ? 'bg-[#FCFBF6] text-[#292E25] font-semibold'
              : 'text-[#4E5547] hover:text-[#292E25]'
          }`}
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>AI Menu Assistant</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'orders'
              ? 'bg-[#FCFBF6] text-[#292E25] font-semibold'
              : 'text-[#4E5547] hover:text-[#292E25]'
          }`}
        >
          <ClipboardList className="w-4 h-4" aria-hidden="true" />
          <span>Orders & Prep ({orders.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeTab === 'settings'
              ? 'bg-[#FCFBF6] text-[#292E25] font-semibold'
              : 'text-[#4E5547] hover:text-[#292E25]'
          }`}
        >
          <Settings className="w-4 h-4" aria-hidden="true" />
          <span>Kitchen Defaults</span>
        </button>
      </div>

      {/* Tab 1: AI Menu Assistant */}
      {activeTab === 'assistant' && (
        <GeminiMenuAssistant
          uid={user.uid}
          getIdToken={() => user.getIdToken()}
          kitchenProfile={kitchenProfile}
          onDishSaved={() => {
            // Live snapshot updates automatically
          }}
        />
      )}

      {/* Tab 2: Menu & Stock */}
      {activeTab === 'menu' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#292E25]">
                Dishes & Daily Portions
              </h2>
              <p className="text-sm text-[#5E6656]">
                Publish dishes to Today’s Menu, adjust remaining portions, or draft new dishes with Gemini.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('assistant')}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-sm font-medium text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#536649]" aria-hidden="true" />
                <span>Paste WhatsApp / Photo</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingDish(null);
                  setShowDishForm(true);
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Dish</span>
              </button>
            </div>
          </div>

          {showDishForm && (
            <DishEditorForm
              uid={user.uid}
              initialDish={editingDish}
              kitchenProfile={kitchenProfile}
              onCancel={() => {
                setShowDishForm(false);
                setEditingDish(null);
              }}
              onSaved={() => {
                setShowDishForm(false);
                setEditingDish(null);
              }}
            />
          )}

          {dishes.length === 0 ? (
            <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-10 text-center space-y-4">
              <h3 className="font-display text-xl font-semibold text-[#292E25]">
                No dishes in your kitchen yet
              </h3>
              <p className="text-sm text-[#4E5547] max-w-md mx-auto">
                Load Edward’s 5 signature neighbourhood dishes to explore right away, or use the AI Menu Assistant to draft from a WhatsApp post.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedDemo}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] disabled:opacity-50 cursor-pointer"
                >
                  {seeding ? 'Loading Sample Menu...' : 'Load Sample Menu (5 Dishes)'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('assistant')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C9D2BE] bg-[#F6F3E9] text-sm font-medium text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
                >
                  Open AI Menu Assistant
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {dishes.map((dish) => (
                <div
                  key={dish.id}
                  className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="w-20 h-16 rounded-xl overflow-hidden bg-[#EAEEDF] shrink-0">
                      {isSafeImageUrl(dish.imageUrl) ? (
                        <img
                          src={dish.imageUrl}
                          alt={dish.name}
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5E6656] tabular-nums">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold ${
                            dish.published
                              ? 'bg-[#EAEEDF] text-[#3F4E37]'
                              : 'bg-[#F4EFE0] text-[#5E4D22]'
                          }`}
                        >
                          {dish.published ? 'Published' : 'Draft'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{dish.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#292E25]">
                          {dish.priceCents > 0 ? formatSgdFromCents(dish.priceCents) : 'Price unset'}
                        </span>
                        {dish.aiExtracted && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="px-2 py-0.5 rounded-md bg-[#F6F3E9] border border-[#D4DCCB] text-[#4E5547]">
                              AI drafted
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-lg font-semibold text-[#292E25] truncate">
                        {dish.name}
                      </h3>

                      <p className="text-xs text-[#5E6656] truncate">
                        {dish.collectionWindow || 'Collection window not set'} ·{' '}
                        {dish.collectionLocation || 'Location not set'}
                      </p>
                    </div>
                  </div>

                  {/* Stock & Action Controls */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="inline-flex items-center border border-[#C9D2BE] rounded-xl bg-[#F6F3E9]">
                      <button
                        type="button"
                        onClick={() => handleAdjustStock(dish, -1)}
                        disabled={dish.remainingPortions <= 0}
                        aria-label={`Decrease portions for ${dish.name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] disabled:opacity-40 rounded-l-xl cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="px-3 text-xs font-semibold tabular-nums text-[#292E25]">
                        {dish.remainingPortions} / {dish.totalPortions} left
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustStock(dish, 1)}
                        disabled={dish.remainingPortions >= dish.totalPortions}
                        aria-label={`Increase portions for ${dish.name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] disabled:opacity-40 rounded-r-xl cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleTogglePublish(dish)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        dish.published
                          ? 'border border-[#C9D2BE] bg-[#F6F3E9] text-[#292E25] hover:bg-[#EAEEDF]'
                          : 'bg-[#536649] text-[#F6F3E9] hover:bg-[#44543C]'
                      }`}
                    >
                      {dish.published ? 'Unpublish' : 'Publish'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingDish(dish);
                        setShowDishForm(true);
                      }}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-xs font-medium text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
                    >
                      Edit
                    </button>

                    {confirmDeleteId === dish.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteDish(dish.id)}
                          className="min-h-[44px] px-3 rounded-xl bg-[#8A4533] text-[#F6F3E9] text-xs font-semibold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[44px] px-3 rounded-xl border border-[#C9D2BE] text-xs text-[#4E5547] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(dish.id)}
                        aria-label={`Delete ${dish.name}`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#D4DCCB] text-[#5E6656] hover:text-[#8A4533] hover:bg-[#F4E8E4] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Orders & Consolidated Prep */}
      {activeTab === 'orders' && (
        <div className="space-y-8">
          {/* Consolidated Preparation Summary */}
          <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#292E25]">
                Consolidated Preparation Quantities
              </h2>
              <p className="text-xs text-[#5E6656]">
                Active portions to cook and pack across confirmed, preparing, and ready orders.
              </p>
            </div>

            {prepSummary.length === 0 ? (
              <p className="text-sm text-[#5E6656] py-4">
                No active portions queued yet. New neighbour orders appear here in real time.
              </p>
            ) : (
              <div className="divide-y divide-[#E3E9DC]">
                {prepSummary.map((row) => (
                  <div
                    key={row.dishId}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <p className="font-medium text-sm text-[#292E25]">{row.dishName}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5E6656]">
                        {row.slots.map(([slot, qty]) => (
                          <span key={slot} className="tabular-nums">
                            {qty}× for {slot}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <span className="font-display text-lg font-semibold text-[#536649] tabular-nums">
                        {row.totalQty} portions
                      </span>
                      <p className="text-xs text-[#5E6656] tabular-nums">
                        {formatSgdFromCents(row.totalCents)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incoming Orders List */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold text-[#292E25]">
                Incoming Neighbour Orders
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#4E5547] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restoreStockOnCancel}
                    onChange={(e) => setRestoreStockOnCancel(e.target.checked)}
                    className="w-4 h-4 accent-[#536649]"
                  />
                  Restore portions when cancelling
                </label>

                <select
                  aria-label="Filter orders by status"
                  value={orderFilter}
                  onChange={(e) => setOrderFilter(e.target.value as 'all' | OrderStatus)}
                  className="min-h-[40px] px-3 rounded-xl bg-[#FCFBF6] border border-[#C9D2BE] text-xs font-medium text-[#292E25] focus:outline-none focus:border-[#536649]"
                >
                  <option value="all">All Statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="preparing">Preparing</option>
                  <option value="ready">Ready for Pickup</option>
                  <option value="collected">Collected</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-8 text-center text-sm text-[#5E6656]">
                No orders match the current filter.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5E6656]">
                        <span className="font-mono font-semibold text-[#292E25]">
                          {order.orderCode}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold ${ORDER_STATUS_BADGE_CLASS[order.status]}`}
                        >
                          {ORDER_STATUS_LABELS[order.status]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(order.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#292E25]">
                          {order.customerName} ({order.customerContact})
                        </span>
                      </div>

                      <p className="text-base font-semibold text-[#292E25] tabular-nums">
                        {order.quantity} × {order.dishName} — {formatSgdFromCents(order.totalCents)}
                      </p>

                      <p className="text-xs text-[#4E5547]">
                        Collect: {order.collectionWindow} · {order.collectionLocation}
                      </p>

                      {order.notes && (
                        <p className="text-xs text-[#5E4D22]">
                          Note: “{order.notes}”
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <label className="sr-only" htmlFor={`status-${order.id}`}>
                        Order status
                      </label>
                      <select
                        id={`status-${order.id}`}
                        value={order.status}
                        onChange={(e) =>
                          updateOrderStatus(
                            order,
                            e.target.value as OrderStatus,
                            restoreStockOnCancel,
                          )
                        }
                        className="min-h-[44px] px-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-xs font-semibold text-[#292E25] focus:outline-none focus:border-[#536649] cursor-pointer"
                      >
                        {(Object.keys(ORDER_STATUS_LABELS) as OrderStatus[]).map((statusKey) => (
                          <option key={statusKey} value={statusKey}>
                            {ORDER_STATUS_LABELS[statusKey]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Kitchen Defaults */}
      {activeTab === 'settings' && (
        <form
          onSubmit={handleSaveProfile}
          className="max-w-2xl bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 sm:p-8 space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-[#292E25]">
              Kitchen & Collection Defaults
            </h2>
            <p className="text-xs text-[#5E6656]">
              Used as quick defaults when drafting new menus and displayed to neighbours on the storefront.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Cook Name</label>
            <input
              type="text"
              required
              maxLength={80}
              value={profileForm.cookName}
              onChange={(e) => setProfileForm((p) => ({ ...p, cookName: e.target.value }))}
              className={settingsInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Neighbourhood Title</label>
            <input
              type="text"
              required
              maxLength={120}
              value={profileForm.neighbourhood}
              onChange={(e) => setProfileForm((p) => ({ ...p, neighbourhood: e.target.value }))}
              className={settingsInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">
              Default Collection Location
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={profileForm.defaultCollectionLocation}
              onChange={(e) =>
                setProfileForm((p) => ({ ...p, defaultCollectionLocation: e.target.value }))
              }
              className={settingsInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">
              Default Collection Window
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={profileForm.defaultCollectionWindow}
              onChange={(e) =>
                setProfileForm((p) => ({ ...p, defaultCollectionWindow: e.target.value }))
              }
              className={settingsInputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">
              Kitchen Note for Neighbours
            </label>
            <textarea
              rows={3}
              maxLength={400}
              value={profileForm.kitchenNote}
              onChange={(e) => setProfileForm((p) => ({ ...p, kitchenNote: e.target.value }))}
              className="w-full p-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] focus:outline-none focus:border-[#536649]"
            />
          </div>

          {profileSavedMsg && (
            <p className="inline-block px-3 py-1 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#3F4E37]">
              {profileSavedMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={profileSaving}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] disabled:opacity-50 cursor-pointer"
          >
            {profileSaving ? 'Saving...' : 'Save Kitchen Defaults'}
          </button>
        </form>
      )}
    </section>
  );
}
