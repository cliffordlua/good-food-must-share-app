import type { KitchenProfile } from '../types/kitchen';

interface HowItWorksSectionProps {
  kitchenProfile: KitchenProfile;
  onBrowseMenu: () => void;
}

export function HowItWorksSection({
  kitchenProfile,
  onBrowseMenu,
}: HowItWorksSectionProps) {
  const steps = [
    {
      num: '01.',
      title: 'Browse Today’s Small Batch',
      body: 'Edward cooks a handful of heritage family recipes each day in limited portions. Check remaining quantities and declared allergens directly on the menu.',
    },
    {
      num: '02.',
      title: 'Reserve Your Portions',
      body: 'Add dishes to your Order Bag and confirm with your name and WhatsApp number. Your portions are held right away—no double-booking.',
    },
    {
      num: '03.',
      title: 'Collect & Pay Upon Pickup',
      body: `Meet at ${kitchenProfile.defaultCollectionLocation} during the stated window with your order code. Pay conveniently via PayNow or cash at collection.`,
    },
  ];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-12">
      <div className="max-w-2xl space-y-3">
        <span className="inline-block px-3 py-1 rounded-md bg-[#EAEEDF] text-xs font-medium text-[#3F4E37]">
          {kitchenProfile.neighbourhood}
        </span>
        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#292E25] text-balance">
          From our family stove to your dinner table
        </h2>
        <p className="text-base text-[#4E5547] leading-relaxed">
          {kitchenProfile.kitchenNote}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-6 border-t border-[#D4DCCB]">
        {steps.map((step) => (
          <div key={step.num} className="space-y-2.5 pt-2">
            <p className="font-display text-sm font-semibold text-[#536649] tabular-nums">
              {step.num}
            </p>
            <h3 className="font-display text-xl font-semibold text-[#292E25]">
              {step.title}
            </h3>
            <p className="text-sm text-[#4E5547] leading-relaxed">{step.body}</p>
          </div>
        ))}
      </div>

      <div>
        <button
          type="button"
          onClick={onBrowseMenu}
          className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] transition-colors cursor-pointer"
        >
          See Today’s Menu
        </button>
      </div>
    </section>
  );
}
