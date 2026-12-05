import { Upload, X } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { compressImageForDish } from '../lib/formatters';
import { saveDish } from '../lib/kitchenService';
import { DEMO_DISH_INPUTS } from '../lib/seedData';
import {
  DISH_CATEGORIES,
  type Dish,
  type DishCategory,
  type DishFormInput,
  type KitchenProfile,
} from '../types/kitchen';

interface DishEditorFormProps {
  uid: string;
  initialDish?: Dish | null;
  kitchenProfile: KitchenProfile;
  onCancel: () => void;
  onSaved: () => void;
}

export function DishEditorForm({
  uid,
  initialDish,
  kitchenProfile,
  onCancel,
  onSaved,
}: DishEditorFormProps) {
  const [name, setName] = useState(initialDish?.name ?? '');
  const [description, setDescription] = useState(initialDish?.description ?? '');
  const [category, setCategory] = useState<DishCategory>(initialDish?.category ?? 'Mains');
  const [priceSgd, setPriceSgd] = useState(
    initialDish && initialDish.priceCents > 0 ? (initialDish.priceCents / 100).toFixed(2) : '',
  );
  const [totalPortions, setTotalPortions] = useState(
    initialDish ? String(initialDish.totalPortions) : '10',
  );
  const [remainingPortions, setRemainingPortions] = useState(
    initialDish ? String(initialDish.remainingPortions) : '10',
  );
  const [portionUnit, setPortionUnit] = useState(initialDish?.portionUnit ?? 'portion');
  const [collectionWindow, setCollectionWindow] = useState(
    initialDish?.collectionWindow || kitchenProfile.defaultCollectionWindow,
  );
  const [collectionLocation, setCollectionLocation] = useState(
    initialDish?.collectionLocation || kitchenProfile.defaultCollectionLocation,
  );
  const [allergens, setAllergens] = useState(initialDish?.allergens ?? '');
  const [dietaryNotes, setDietaryNotes] = useState(initialDish?.dietaryNotes ?? '');
  const [imageUrl, setImageUrl] = useState(initialDish?.imageUrl ?? '');
  const [published, setPublished] = useState(initialDish?.published ?? false);
  const [aiConfirmedByCook, setAiConfirmedByCook] = useState(
    initialDish ? initialDish.aiConfirmedByCook : true,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const processed = await compressImageForDish(file);
      setImageUrl(processed.dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedPrice = Number(priceSgd);
    const parsedTotal = Math.max(1, Math.round(Number(totalPortions) || 1));
    const parsedRemaining = Math.max(0, Math.min(parsedTotal, Math.round(Number(remainingPortions) || 0)));

    if (!name.trim() || !description.trim()) {
      setError('Please enter both a dish name and description.');
      return;
    }

    if (published) {
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
        setError('Published dishes must have an SGD price of at least S$1.00.');
        return;
      }
      if (!collectionWindow.trim() || !collectionLocation.trim()) {
        setError('Published dishes require a collection window and location.');
        return;
      }
      if (!aiConfirmedByCook) {
        setError('Please confirm that all dish details and allergens are verified before publishing.');
        return;
      }
    }

    setSaving(true);
    const input: DishFormInput = {
      name: name.trim(),
      description: description.trim(),
      category,
      priceCents: Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 100) : 0,
      totalPortions: parsedTotal,
      remainingPortions: parsedRemaining,
      portionUnit: portionUnit.trim() || 'portion',
      collectionWindow: collectionWindow.trim(),
      collectionLocation: collectionLocation.trim(),
      allergens: allergens.trim(),
      dietaryNotes: dietaryNotes.trim(),
      imageUrl: imageUrl.trim(),
      published,
      aiExtracted: initialDish?.aiExtracted ?? false,
      aiConfirmedByCook: aiConfirmedByCook || published,
    };

    try {
      await saveDish(input, uid, initialDish?.id);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save dish.');
      setSaving(false);
    }
  };

  const fieldClass =
    'w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]';

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 sm:p-8 space-y-6"
    >
      <div className="flex items-center justify-between gap-4 border-b border-[#E3E9DC] pb-4">
        <h3 className="font-display text-xl font-semibold text-[#292E25]">
          {initialDish ? `Edit Dish: ${initialDish.name}` : 'Create New Dish Listing'}
        </h3>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[40px] px-3.5 rounded-xl border border-[#C9D2BE] text-xs font-medium text-[#4E5547] hover:bg-[#EAEEDF] cursor-pointer"
        >
          Cancel
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Photo picker */}
        <div className="space-y-3">
          <span className="block text-xs font-semibold text-[#292E25]">Dish Photograph</span>
          {imageUrl ? (
            <div className="relative aspect-[4/3] rounded-xl overflow-hidden border border-[#C9D2BE] bg-[#EAEEDF]">
              <img src={imageUrl} alt={name || 'Dish preview'} className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                aria-label="Remove dish photo"
                className="absolute top-2 right-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#292E25]/85 text-[#F6F3E9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 aspect-[4/3] rounded-xl border border-dashed border-[#A9B49A] bg-[#F6F3E9] hover:bg-[#EAEEDF] p-4 text-center cursor-pointer transition-colors">
              <Upload className="w-6 h-6 text-[#536649]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#292E25]">Upload food photo</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs text-[#5E6656]">Or pick from Edward’s kitchen gallery:</span>
            <div className="grid grid-cols-5 gap-1.5">
              {DEMO_DISH_INPUTS.map((demo) => (
                <button
                  key={demo.imageUrl}
                  type="button"
                  onClick={() => setImageUrl(demo.imageUrl)}
                  title={demo.name}
                  className={`aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                    imageUrl === demo.imageUrl ? 'border-[#536649]' : 'border-transparent'
                  }`}
                >
                  <img src={demo.imageUrl} alt={demo.name} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Fields */}
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Dish Name</label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as DishCategory)}
              className={fieldClass}
            >
              {DISH_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Price (SGD)</label>
            <input
              type="number"
              step="0.50"
              min="0"
              max="500"
              placeholder="14.00"
              value={priceSgd}
              onChange={(e) => setPriceSgd(e.target.value)}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Description</label>
            <textarea
              rows={3}
              required
              maxLength={1000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] focus:outline-none focus:border-[#536649]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Total Portions</label>
            <input
              type="number"
              min="1"
              max="500"
              value={totalPortions}
              onChange={(e) => {
                const val = e.target.value;
                setTotalPortions(val);
                if (!initialDish) setRemainingPortions(val);
              }}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Remaining Portions</label>
            <input
              type="number"
              min="0"
              max={Number(totalPortions) || 500}
              value={remainingPortions}
              onChange={(e) => setRemainingPortions(e.target.value)}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Portion Unit</label>
            <input
              type="text"
              maxLength={40}
              value={portionUnit}
              onChange={(e) => setPortionUnit(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Collection Window</label>
            <input
              type="text"
              maxLength={120}
              value={collectionWindow}
              onChange={(e) => setCollectionWindow(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Collection Location</label>
            <input
              type="text"
              maxLength={160}
              value={collectionLocation}
              onChange={(e) => setCollectionLocation(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Allergens</label>
            <input
              type="text"
              maxLength={240}
              placeholder="e.g. Soy, Shellfish, Peanuts"
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#4E5547]">Dietary Notes</label>
            <input
              type="text"
              maxLength={120}
              placeholder="e.g. No pork, no lard"
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              className={fieldClass}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-[#E3E9DC]">
        <div className="space-y-2">
          <label className="flex items-center gap-2.5 text-sm font-medium text-[#292E25] cursor-pointer">
            <input
              type="checkbox"
              checked={published}
              onChange={(e) => {
                setPublished(e.target.checked);
                if (e.target.checked) setAiConfirmedByCook(true);
              }}
              className="w-4 h-4 accent-[#536649]"
            />
            Publish immediately on Today’s Menu
          </label>
          <label className="flex items-center gap-2.5 text-xs text-[#4E5547] cursor-pointer">
            <input
              type="checkbox"
              checked={aiConfirmedByCook}
              onChange={(e) => setAiConfirmedByCook(e.target.checked)}
              className="w-4 h-4 accent-[#536649]"
            />
            Confirm price, portions, allergens, and pickup details are accurate
          </label>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-sm font-medium text-[#292E25] hover:bg-[#EAEEDF] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : initialDish ? 'Save Changes' : 'Save Dish'}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
        >
          {error}
        </div>
      )}
    </form>
  );
}
