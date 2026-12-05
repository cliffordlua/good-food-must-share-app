import { Minus, Plus, Trash2, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { formatSgdFromCents } from '../lib/formatters';
import { placeOrderTransaction } from '../lib/kitchenService';
import type { CartItem, CustomerReceipt, Dish } from '../types/kitchen';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  liveDishes: Dish[];
  onClose: () => void;
  onUpdateQuantity: (dishId: string, nextQty: number) => void;
  onRemoveItem: (dishId: string) => void;
  onOrderSuccess: (receipt: CustomerReceipt) => void;
}

export function CartDrawer({
  isOpen,
  items,
  liveDishes,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onOrderSuccess,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const enrichedItems = items.map((item) => {
    const fresh = liveDishes.find((d) => d.id === item.dish.id) ?? item.dish;
    const cappedQty = Math.min(item.quantity, Math.max(0, fresh.remainingPortions));
    return { dish: fresh, quantity: item.quantity, cappedQty };
  });

  const subtotalCents = enrichedItems.reduce(
    (sum, item) => sum + item.dish.priceCents * item.quantity,
    0,
  );

  const hasStockConflict = enrichedItems.some(
    (item) => !item.dish.published || item.dish.remainingPortions < item.quantity,
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (items.length === 0) return;
    if (hasStockConflict) {
      setErrorMessage('One or more dishes in your bag no longer have enough portions. Please adjust quantities.');
      return;
    }

    setSubmitting(true);
    try {
      const receipt = await placeOrderTransaction(
        enrichedItems.map((entry) => ({ dish: entry.dish, quantity: entry.quantity })),
        {
          name: customerName,
          contact: customerContact,
          notes,
        },
      );
      setCustomerName('');
      setCustomerContact('');
      setNotes('');
      onOrderSuccess(receipt);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to place order right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your order bag"
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#292E25]/45 backdrop-blur-xs"
    >
      <div className="w-full sm:max-w-md bg-[#F6F3E9] border-t sm:border-t-0 sm:border-l border-[#D4DCCB] rounded-t-3xl sm:rounded-none flex flex-col max-h-[92vh] sm:max-h-screen">
        {/* Grab handle on mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#A9B49A]" />
        </div>

        <div className="px-6 py-4 border-b border-[#D4DCCB] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#292E25]">
              Your Order Bag
            </h2>
            <p className="text-xs text-[#5E6656]">
              PayNow or cash upon collection from Edward’s kitchen
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order bag"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#D4DCCB] bg-[#FCFBF6] text-[#292E25] hover:bg-[#EAEEDF] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {enrichedItems.length === 0 ? (
            <div className="py-12 px-4 rounded-2xl bg-[#EAEEDF]/60 border border-[#D4DCCB] text-center space-y-2">
              <p className="font-display text-lg text-[#292E25]">Your bag is empty</p>
              <p className="text-sm text-[#4E5547]">
                Browse today’s home-cooked dishes and reserve portions before they sell out.
              </p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-[#D4DCCB]">
                {enrichedItems.map(({ dish, quantity }) => {
                  const exceedsStock = quantity > dish.remainingPortions || !dish.published;
                  return (
                    <li key={dish.id} className="py-4 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-medium text-sm text-[#292E25]">{dish.name}</p>
                          <p className="text-xs text-[#5E6656] tabular-nums">
                            {formatSgdFromCents(dish.priceCents)} / {dish.portionUnit} ·{' '}
                            {dish.remainingPortions} left
                          </p>
                          <p className="text-xs text-[#5E6656] mt-0.5">
                            Collect: {dish.collectionWindow}
                          </p>
                        </div>
                        <p className="text-sm font-semibold text-[#292E25] tabular-nums shrink-0">
                          {formatSgdFromCents(dish.priceCents * quantity)}
                        </p>
                      </div>

                      {exceedsStock && (
                        <p className="text-xs font-medium text-[#8A4533]">
                          {dish.remainingPortions === 0
                            ? 'This dish just sold out. Please remove it to proceed.'
                            : `Only ${dish.remainingPortions} remaining. Please reduce quantity.`}
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        <div className="inline-flex items-center border border-[#C9D2BE] rounded-xl bg-[#FCFBF6]">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(dish.id, quantity - 1)}
                            aria-label={`Decrease ${dish.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] rounded-l-xl cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold tabular-nums text-[#292E25]">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(dish.id, quantity + 1)}
                            disabled={quantity >= dish.remainingPortions}
                            aria-label={`Increase ${dish.name}`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] disabled:opacity-40 rounded-r-xl cursor-pointer disabled:cursor-not-allowed"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRemoveItem(dish.id)}
                          className="inline-flex items-center gap-1.5 min-h-[40px] px-2.5 text-xs font-medium text-[#5E6656] hover:text-[#8A4533] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <form id="checkout-form" onSubmit={handleSubmit} className="space-y-4 pt-4 border-t border-[#D4DCCB]">
                <h3 className="font-display text-base font-semibold text-[#292E25]">
                  Collection Details
                </h3>

                <div className="space-y-1.5">
                  <label htmlFor="customer-name" className="block text-xs font-medium text-[#4E5547]">
                    Your Name
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    required
                    maxLength={80}
                    placeholder="e.g. Alex Tan (Sample Unit #04-12)"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FCFBF6] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="customer-contact" className="block text-xs font-medium text-[#4E5547]">
                    WhatsApp / Mobile Number
                  </label>
                  <input
                    id="customer-contact"
                    type="tel"
                    required
                    minLength={4}
                    maxLength={40}
                    placeholder="e.g. 9000 0000"
                    value={customerContact}
                    onChange={(e) => setCustomerContact(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#FCFBF6] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="customer-notes" className="block text-xs font-medium text-[#4E5547]">
                    Note for Edward (optional)
                  </label>
                  <textarea
                    id="customer-notes"
                    rows={2}
                    maxLength={240}
                    placeholder="e.g. Less spicy sambal, picking up around 6:15 PM"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCFBF6] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]"
                  />
                </div>
              </form>
            </>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
            >
              {errorMessage}
            </div>
          )}
        </div>

        {enrichedItems.length > 0 && (
          <div className="px-6 py-4 border-t border-[#D4DCCB] bg-[#FCFBF6] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#4E5547]">Total (PayNow / Cash on pickup)</span>
              <span className="text-lg font-semibold text-[#292E25] tabular-nums">
                {formatSgdFromCents(subtotalCents)}
              </span>
            </div>

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting || hasStockConflict}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-semibold hover:bg-[#44543C] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] transition-all cursor-pointer"
            >
              {submitting ? 'Reserving your portions...' : 'Confirm Order'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
