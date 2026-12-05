import { Minus, Plus, Utensils } from 'lucide-react';
import { useState } from 'react';
import { formatSgdFromCents, isSafeImageUrl } from '../lib/formatters';
import type { Dish } from '../types/kitchen';

interface DishCardProps {
  dish: Dish;
  inBagQuantity: number;
  isPreviewOnly?: boolean;
  onAddToBag: (dish: Dish, quantity: number) => void;
}

export function DishCard({
  dish,
  inBagQuantity,
  isPreviewOnly = false,
  onAddToBag,
}: DishCardProps) {
  const [selectedQty, setSelectedQty] = useState(1);
  const [imageError, setImageError] = useState(false);

  const isSoldOut = dish.remainingPortions <= 0;
  const maxAddable = Math.max(0, dish.remainingPortions - inBagQuantity);
  const clampedQty = Math.max(1, Math.min(selectedQty, Math.max(1, maxAddable)));
  const showFallback = imageError || !isSafeImageUrl(dish.imageUrl);

  const handleDecrement = () => {
    setSelectedQty((q) => Math.max(1, q - 1));
  };

  const handleIncrement = () => {
    setSelectedQty((q) => Math.min(Math.max(1, maxAddable), q + 1));
  };

  const handleAdd = () => {
    if (isSoldOut || maxAddable <= 0 || isPreviewOnly) return;
    onAddToBag(dish, clampedQty);
    setSelectedQty(1);
  };

  return (
    <article className="flex flex-col bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[#A9B49A]">
      {/* 4:3 Appetising Food Photography */}
      <div className="relative aspect-[4/3] w-full bg-[#EAEEDF] overflow-hidden">
        {!showFallback ? (
          <img
            src={dish.imageUrl}
            alt={dish.name}
            referrerPolicy="no-referrer"
            onError={() => setImageError(true)}
            className={`w-full h-full object-cover transition-transform duration-300 ${
              isSoldOut ? 'grayscale opacity-60' : 'hover:scale-[1.02]'
            }`}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#EAEEDF] text-[#536649] p-6 text-center">
            <Utensils className="w-8 h-8 opacity-70" aria-hidden="true" />
            <span className="font-display text-base font-medium text-[#292E25]">
              {dish.name}
            </span>
          </div>
        )}

        {isSoldOut && (
          <div className="absolute inset-0 bg-[#292E25]/45 flex items-center justify-center p-4">
            <span className="px-4 py-1.5 rounded-lg bg-[#F6F3E9] text-[#292E25] text-sm font-semibold tracking-tight border border-[#D4DCCB]">
              Sold out for today
            </span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="flex-1 flex flex-col p-5 sm:p-6 gap-4">
        <div className="space-y-2.5">
          {/* Category & Portion Status Label */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <span className="font-medium text-[#5E6656]">{dish.category}</span>
            <span
              className={`px-2.5 py-0.5 rounded-md font-semibold ${
                isSoldOut
                  ? 'bg-[#F4E8E4] text-[#8A4533]'
                  : 'bg-[#EAEEDF] text-[#3F4E37]'
              }`}
            >
              {isSoldOut
                ? 'Sold out'
                : `${dish.remainingPortions} of ${dish.totalPortions} ${dish.portionUnit}s left`}
            </span>
          </div>

          <h3 className="font-display text-xl font-semibold text-[#292E25] leading-snug">
            {dish.name}
          </h3>

          <p className="text-sm text-[#4E5547] leading-relaxed line-clamp-3">
            {dish.description}
          </p>
        </div>

        {/* Allergen & Collection Info */}
        <div className="pt-3.5 border-t border-[#E3E9DC] space-y-1.5 text-xs text-[#4E5547]">
          {dish.allergens && (
            <p>
              <span className="font-semibold text-[#292E25]">Allergens:</span> {dish.allergens}
              {dish.dietaryNotes ? ` · ${dish.dietaryNotes}` : ''}
            </p>
          )}
          {!dish.allergens && dish.dietaryNotes && (
            <p>
              <span className="font-semibold text-[#292E25]">Dietary:</span> {dish.dietaryNotes}
            </p>
          )}
          <p>
            <span className="font-semibold text-[#292E25]">Collect:</span> {dish.collectionWindow}
          </p>
          <p className="truncate" title={dish.collectionLocation}>
            <span className="font-semibold text-[#292E25]">Point:</span> {dish.collectionLocation}
          </p>
        </div>

        {/* Price + Action Row */}
        <div className="mt-auto pt-3.5 border-t border-[#E3E9DC] flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="text-xl font-semibold text-[#292E25] tabular-nums">
                {formatSgdFromCents(dish.priceCents)}
              </span>
              <span className="text-xs text-[#5E6656] ml-1.5">/ {dish.portionUnit}</span>
            </div>
            {inBagQuantity > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#536649] tabular-nums">
                {inBagQuantity} in bag
              </span>
            )}
          </div>

          {isPreviewOnly ? (
            <div className="min-h-[44px] flex items-center justify-center rounded-xl bg-[#EAEEDF] text-[#4E5547] text-xs font-medium px-3 text-center">
              Sample showcase · Publish from Kitchen Studio to accept orders
            </div>
          ) : isSoldOut ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[44px] rounded-xl bg-[#EAEEDF] text-[#646C5C] text-sm font-medium cursor-not-allowed"
            >
              Sold Out
            </button>
          ) : maxAddable <= 0 ? (
            <button
              type="button"
              disabled
              className="w-full min-h-[44px] rounded-xl bg-[#EAEEDF] text-[#4E5547] text-sm font-medium cursor-not-allowed"
            >
              All remaining portions in your bag
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <div className="inline-flex items-center border border-[#C9D2BE] rounded-xl bg-[#F6F3E9]">
                <button
                  type="button"
                  onClick={handleDecrement}
                  aria-label={`Decrease quantity for ${dish.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] rounded-l-xl transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center text-sm font-semibold tabular-nums text-[#292E25]">
                  {clampedQty}
                </span>
                <button
                  type="button"
                  onClick={handleIncrement}
                  disabled={clampedQty >= maxAddable}
                  aria-label={`Increase quantity for ${dish.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#292E25] hover:bg-[#EAEEDF] disabled:opacity-40 rounded-r-xl transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAdd}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
              >
                Add to Bag
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
