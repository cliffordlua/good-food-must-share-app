import { CheckCircle2, Clock, MapPin } from 'lucide-react';
import { formatSgdFromCents, formatTimestamp } from '../lib/formatters';
import type { CustomerReceipt } from '../types/kitchen';

interface OrderConfirmationViewProps {
  receipts: CustomerReceipt[];
  latestReceipt: CustomerReceipt | null;
  onBackToMenu: () => void;
}

export function OrderConfirmationView({
  receipts,
  latestReceipt,
  onBackToMenu,
}: OrderConfirmationViewProps) {
  if (receipts.length === 0) {
    return (
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h2 className="font-display text-3xl font-semibold text-[#292E25]">
          No orders placed in this visit yet
        </h2>
        <p className="text-sm sm:text-base text-[#4E5547] max-w-md mx-auto">
          Reserve portions from Today’s Menu and your collection code and pickup details will appear right here.
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onBackToMenu}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] transition-colors cursor-pointer"
          >
            Browse Today’s Menu
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      {latestReceipt && (
        <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="w-7 h-7 text-[#536649] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5">
              <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#3F4E37]">
                Order confirmed · Portions reserved
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#292E25]">
                Thank you, {latestReceipt.customerName}
              </h2>
              <p className="text-sm text-[#4E5547]">
                Show reference code{' '}
                <span className="font-mono font-semibold text-[#292E25] bg-[#EAEEDF] px-2 py-0.5 rounded">
                  {latestReceipt.orderCode}
                </span>{' '}
                when collecting from Edward.
              </p>
            </div>
          </div>

          <div className="border-t border-b border-[#E3E9DC] py-4 space-y-3">
            {latestReceipt.items.map((item) => (
              <div key={item.orderId} className="flex items-start justify-between gap-4 text-sm">
                <div className="space-y-0.5">
                  <p className="font-medium text-[#292E25]">
                    {item.quantity} × {item.dishName}
                  </p>
                  <p className="text-xs text-[#5E6656] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#536649]" aria-hidden="true" />
                      {item.collectionWindow}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#536649]" aria-hidden="true" />
                      {item.collectionLocation}
                    </span>
                  </p>
                </div>
                <span className="font-semibold text-[#292E25] tabular-nums shrink-0">
                  {formatSgdFromCents(item.totalCents)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-[#5E6656] space-y-0.5">
              <p>Contact: {latestReceipt.customerContact}</p>
              {latestReceipt.notes && <p>Note: {latestReceipt.notes}</p>}
              <p>Payment via PayNow or cash upon collection.</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#5E6656]">Total due on pickup</p>
              <p className="text-2xl font-semibold text-[#292E25] tabular-nums">
                {formatSgdFromCents(latestReceipt.totalCents)}
              </p>
            </div>
          </div>
        </div>
      )}

      {receipts.length > (latestReceipt ? 1 : 0) && (
        <div className="space-y-4">
          <h3 className="font-display text-xl font-semibold text-[#292E25]">
            Earlier Orders This Visit
          </h3>
          <div className="space-y-3">
            {receipts
              .filter((r) => !latestReceipt || r.orderCode !== latestReceipt.orderCode)
              .map((receipt) => (
                <div
                  key={receipt.orderCode}
                  className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#5E6656]">
                      <span className="font-mono font-semibold text-[#292E25]">
                        {receipt.orderCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(receipt.createdAtIso)}</span>
                    </div>
                    <p className="text-sm font-medium text-[#292E25]">
                      {receipt.items.map((i) => `${i.quantity}× ${i.dishName}`).join(', ')}
                    </p>
                  </div>
                  <p className="text-base font-semibold text-[#292E25] tabular-nums shrink-0">
                    {formatSgdFromCents(receipt.totalCents)}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      <div>
        <button
          type="button"
          onClick={onBackToMenu}
          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-[#292E25] text-sm font-medium hover:bg-[#EAEEDF] transition-colors cursor-pointer"
        >
          Back to Today’s Menu
        </button>
      </div>
    </section>
  );
}
