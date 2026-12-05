import { AlertCircle, Check, Sparkles, Upload, X } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { compressImageForDish } from '../lib/formatters';
import { extractDishesWithGemini, saveDish } from '../lib/kitchenService';
import { SAMPLE_WHATSAPP_ANNOUNCEMENTS } from '../lib/seedData';
import {
  DISH_CATEGORIES,
  type DishCategory,
  type DishFormInput,
  type ExtractedDishDraft,
  type KitchenProfile,
} from '../types/kitchen';

interface EditableAiDraft {
  localId: string;
  name: string;
  description: string;
  category: DishCategory;
  priceSgdInput: string;
  totalPortionsInput: string;
  portionUnit: string;
  collectionWindow: string;
  collectionLocation: string;
  allergens: string;
  dietaryNotes: string;
  imageUrl: string;
  missingFields: string[];
  confirmationQuestions: string[];
  confidenceNote: string;
  cookApproved: boolean;
  saving: boolean;
  savedStatus: 'none' | 'draft' | 'published';
  error: string | null;
}

interface GeminiMenuAssistantProps {
  uid: string;
  getIdToken: () => Promise<string>;
  kitchenProfile: KitchenProfile;
  onDishSaved: () => void;
}

function toEditableDraft(
  raw: ExtractedDishDraft,
  index: number,
  uploadedImageDataUrl: string,
): EditableAiDraft {
  return {
    localId: `ai-draft-${Date.now()}-${index}`,
    name: raw.name ?? '',
    description: raw.description ?? '',
    category: DISH_CATEGORIES.includes(raw.category) ? raw.category : 'Mains',
    priceSgdInput:
      typeof raw.priceSgd === 'number' && Number.isFinite(raw.priceSgd)
        ? raw.priceSgd.toFixed(2)
        : '',
    totalPortionsInput:
      typeof raw.totalPortions === 'number' && Number.isFinite(raw.totalPortions)
        ? String(raw.totalPortions)
        : '',
    portionUnit: raw.portionUnit ?? 'portion',
    collectionWindow: raw.collectionWindow ?? '',
    collectionLocation: raw.collectionLocation ?? '',
    allergens: raw.allergens ?? '',
    dietaryNotes: raw.dietaryNotes ?? '',
    imageUrl: uploadedImageDataUrl,
    missingFields: Array.isArray(raw.missingFields) ? raw.missingFields : [],
    confirmationQuestions: Array.isArray(raw.confirmationQuestions)
      ? raw.confirmationQuestions
      : [],
    confidenceNote: raw.confidenceNote ?? '',
    cookApproved: false,
    saving: false,
    savedStatus: 'none',
    error: null,
  };
}

export function GeminiMenuAssistant({
  uid,
  getIdToken,
  kitchenProfile,
  onDishSaved,
}: GeminiMenuAssistantProps) {
  const [announcementText, setAnnouncementText] = useState('');
  const [uploadedPhoto, setUploadedPhoto] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: 'image/jpeg';
  } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<EditableAiDraft[]>([]);

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExtractError(null);
    try {
      const processed = await compressImageForDish(file);
      setUploadedPhoto(processed);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleExtract = async (e: FormEvent) => {
    e.preventDefault();
    setExtractError(null);
    if (!announcementText.trim() && !uploadedPhoto) {
      setExtractError('Paste a WhatsApp announcement or upload a food photograph to begin.');
      return;
    }

    setExtracting(true);
    try {
      const token = await getIdToken();
      const extracted = await extractDishesWithGemini(token, {
        announcementText: announcementText.trim(),
        imageBase64: uploadedPhoto?.base64,
        imageMimeType: uploadedPhoto?.mimeType,
      });

      if (extracted.length === 0) {
        setExtractError(
          'Gemini did not detect any dishes in that message or photo. Try adding a dish name or clearer photo.',
        );
        return;
      }

      setDrafts(
        extracted.map((item, idx) =>
          toEditableDraft(item, idx, uploadedPhoto?.dataUrl ?? ''),
        ),
      );
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : 'Unable to reach Gemini menu assistant.',
      );
    } finally {
      setExtracting(false);
    }
  };

  const updateDraft = (localId: string, patch: Partial<EditableAiDraft>) => {
    setDrafts((prev) =>
      prev.map((d) => (d.localId === localId ? { ...d, ...patch, error: null } : d)),
    );
  };

  const applyDefaultCollection = (localId: string) => {
    updateDraft(localId, {
      collectionWindow: kitchenProfile.defaultCollectionWindow,
      collectionLocation: kitchenProfile.defaultCollectionLocation,
    });
  };

  const handleSaveDraft = async (draft: EditableAiDraft, publishNow: boolean) => {
    const parsedPrice = Number(draft.priceSgdInput);
    const parsedPortions = Math.round(Number(draft.totalPortionsInput));

    if (!draft.name.trim()) {
      updateDraft(draft.localId, { error: 'Please enter a dish name.' });
      return;
    }
    if (!draft.description.trim()) {
      updateDraft(draft.localId, { error: 'Please enter a short description.' });
      return;
    }

    if (publishNow) {
      if (!draft.cookApproved) {
        updateDraft(draft.localId, {
          error: 'Please tick the confirmation box after reviewing all details before publishing.',
        });
        return;
      }
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
        updateDraft(draft.localId, {
          error: 'Please confirm an SGD price of at least S$1.00 before publishing.',
        });
        return;
      }
      if (!Number.isFinite(parsedPortions) || parsedPortions < 1) {
        updateDraft(draft.localId, {
          error: 'Please enter at least 1 available portion before publishing.',
        });
        return;
      }
      if (!draft.collectionWindow.trim() || !draft.collectionLocation.trim()) {
        updateDraft(draft.localId, {
          error: 'Please confirm both collection window and pickup location before publishing.',
        });
        return;
      }
    }

    updateDraft(draft.localId, { saving: true, error: null });

    const safePortions = Number.isFinite(parsedPortions) && parsedPortions >= 1 ? parsedPortions : 1;
    const safePriceCents =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice * 100) : 0;

    const payload: DishFormInput = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      category: draft.category,
      priceCents: safePriceCents,
      totalPortions: safePortions,
      remainingPortions: safePortions,
      portionUnit: draft.portionUnit.trim() || 'portion',
      collectionWindow: draft.collectionWindow.trim(),
      collectionLocation: draft.collectionLocation.trim(),
      allergens: draft.allergens.trim(),
      dietaryNotes: draft.dietaryNotes.trim(),
      imageUrl: draft.imageUrl,
      published: publishNow,
      aiExtracted: true,
      aiConfirmedByCook: draft.cookApproved || publishNow,
    };

    try {
      await saveDish(payload, uid);
      updateDraft(draft.localId, {
        saving: false,
        savedStatus: publishNow ? 'published' : 'draft',
      });
      onDishSaved();
    } catch (err) {
      updateDraft(draft.localId, {
        saving: false,
        error: err instanceof Error ? err.message : 'Could not save dish.',
      });
    }
  };

  const inputClass =
    'w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]';

  return (
    <div className="space-y-8">
      <div className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#536649]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Gemini Menu Assistant</span>
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#292E25]">
            Turn a WhatsApp post or food photo into a menu listing
          </h2>
          <p className="text-sm text-[#4E5547] max-w-2xl leading-relaxed">
            Paste your usual WhatsApp announcement, upload a dish photograph, or both. Gemini extracts what is stated and flags any missing price, portions, allergens, or collection details for you to confirm.
          </p>
        </div>

        {/* Sample WhatsApp Quick-Fill Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#5E6656] mr-1">Sample WhatsApp posts:</span>
          {SAMPLE_WHATSAPP_ANNOUNCEMENTS.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => setAnnouncementText(sample.text)}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#C9D2BE] bg-[#EAEEDF]/60 text-xs font-medium text-[#292E25] hover:bg-[#EAEEDF] transition-colors cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleExtract} className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 space-y-2">
              <label htmlFor="whatsapp-input" className="block text-xs font-semibold text-[#292E25]">
                WhatsApp Food Announcement
              </label>
              <textarea
                id="whatsapp-input"
                rows={6}
                maxLength={4000}
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="Paste your WhatsApp message here (e.g. Cooking Tau Eu Bak tonight, $14 per portion, 10 portions, collect 5:30–7pm at Blk 999 Demo Crescent Lift A...)"
                className="w-full p-4 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] placeholder:text-[#858D7D] focus:outline-none focus:border-[#536649]"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#292E25]">
                Food Photograph (optional)
              </span>
              {uploadedPhoto ? (
                <div className="relative rounded-xl overflow-hidden border border-[#C9D2BE] bg-[#EAEEDF] aspect-[4/3]">
                  <img
                    src={uploadedPhoto.dataUrl}
                    alt="Uploaded dish preview"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setUploadedPhoto(null)}
                    aria-label="Remove uploaded photo"
                    className="absolute top-2 right-2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#292E25]/85 text-[#F6F3E9] hover:bg-[#292E25] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#A9B49A] bg-[#F6F3E9] hover:bg-[#EAEEDF] aspect-[4/3] p-4 text-center cursor-pointer transition-colors">
                  <Upload className="w-6 h-6 text-[#536649]" aria-hidden="true" />
                  <span className="text-xs font-medium text-[#292E25]">
                    Upload dish photo
                  </span>
                  <span className="text-xs text-[#5E6656]">JPEG, PNG, or WebP</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoSelect}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          {extractError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
            >
              {extractError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-xs text-[#5E6656]">
              Nothing goes live until you review and approve the extracted listing below.
            </p>
            <button
              type="submit"
              disabled={extracting}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              {extracting ? 'Extracting dish details...' : 'Draft Menu Listing'}
            </button>
          </div>
        </form>
      </div>

      {/* Review & Confirm Cards */}
      {drafts.length > 0 && (
        <div className="space-y-6">
          <h3 className="font-display text-xl font-semibold text-[#292E25]">
            Review & Confirm Extracted Listings ({drafts.length})
          </h3>

          {drafts.map((draft) => {
            const hasQuestions =
              draft.confirmationQuestions.length > 0 || draft.missingFields.length > 0;

            return (
              <div
                key={draft.localId}
                className="bg-[#FCFBF6] border border-[#D4DCCB] rounded-2xl p-6 sm:p-8 space-y-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#5E6656]">
                      AI Draft · {draft.confidenceNote || 'Extracted from your input'}
                    </p>
                    <h4 className="font-display text-xl font-semibold text-[#292E25]">
                      {draft.name || 'Confirm Dish Name'}
                    </h4>
                  </div>

                  {draft.savedStatus !== 'none' && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EAEEDF] text-xs font-semibold text-[#3F4E37]">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      {draft.savedStatus === 'published' ? 'Published to Today’s Menu' : 'Saved as Draft'}
                    </span>
                  )}
                </div>

                {/* Missing Info Confirmation Callout */}
                {hasQuestions && (
                  <div className="rounded-xl bg-[#F4EFE0] border border-[#D6CBA8] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#5E4D22]">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Please confirm missing or unverified details before publishing</span>
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-[#4F411D]">
                      {draft.confirmationQuestions.map((q, idx) => (
                        <li key={idx}>{q}</li>
                      ))}
                    </ul>
                    {(!draft.collectionWindow || !draft.collectionLocation) && (
                      <button
                        type="button"
                        onClick={() => applyDefaultCollection(draft.localId)}
                        className="mt-1 inline-flex items-center min-h-[36px] px-3 py-1 rounded-lg bg-[#FCFBF6] border border-[#CBBF99] text-xs font-medium text-[#4F411D] hover:bg-[#EAE3CB] cursor-pointer"
                      >
                        Fill default pickup ({kitchenProfile.defaultCollectionWindow} ·{' '}
                        {kitchenProfile.defaultCollectionLocation})
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">Dish Name</label>
                    <input
                      type="text"
                      maxLength={120}
                      value={draft.name}
                      onChange={(e) => updateDraft(draft.localId, { name: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">Category</label>
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        updateDraft(draft.localId, { category: e.target.value as DishCategory })
                      }
                      className={inputClass}
                    >
                      {DISH_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3 space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">Description</label>
                    <textarea
                      rows={3}
                      maxLength={1000}
                      value={draft.description}
                      onChange={(e) => updateDraft(draft.localId, { description: e.target.value })}
                      className="w-full p-3.5 rounded-xl bg-[#F6F3E9] border border-[#C9D2BE] text-sm text-[#292E25] focus:outline-none focus:border-[#536649]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">
                      Price (SGD){!draft.priceSgdInput && <span className="text-[#8A4533]"> · Missing</span>}
                    </label>
                    <input
                      type="number"
                      step="0.50"
                      min="1"
                      max="500"
                      placeholder="e.g. 14.00"
                      value={draft.priceSgdInput}
                      onChange={(e) => updateDraft(draft.localId, { priceSgdInput: e.target.value })}
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">
                      Available Portions
                      {!draft.totalPortionsInput && <span className="text-[#8A4533]"> · Missing</span>}
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      placeholder="e.g. 10"
                      value={draft.totalPortionsInput}
                      onChange={(e) =>
                        updateDraft(draft.localId, { totalPortionsInput: e.target.value })
                      }
                      className={`${inputClass} tabular-nums`}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">Portion Unit</label>
                    <input
                      type="text"
                      maxLength={40}
                      placeholder="portion, bowl, box"
                      value={draft.portionUnit}
                      onChange={(e) => updateDraft(draft.localId, { portionUnit: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">
                      Collection Window
                      {!draft.collectionWindow && <span className="text-[#8A4533]"> · Missing</span>}
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="e.g. Today, 5:30 PM – 7:00 PM"
                      value={draft.collectionWindow}
                      onChange={(e) =>
                        updateDraft(draft.localId, { collectionWindow: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">
                      Collection Location
                      {!draft.collectionLocation && <span className="text-[#8A4533]"> · Missing</span>}
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="e.g. Blk 999 Demo Crescent, Lift Lobby A"
                      value={draft.collectionLocation}
                      onChange={(e) =>
                        updateDraft(draft.localId, { collectionLocation: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">
                      Allergens (confirm before publishing)
                    </label>
                    <input
                      type="text"
                      maxLength={240}
                      placeholder="e.g. Shellfish, Soy, Peanuts, Egg (or None declared)"
                      value={draft.allergens}
                      onChange={(e) => updateDraft(draft.localId, { allergens: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[#4E5547]">Dietary Notes</label>
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="e.g. No pork, no lard"
                      value={draft.dietaryNotes}
                      onChange={(e) => updateDraft(draft.localId, { dietaryNotes: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                {/* Mandatory Cook Approval Gate */}
                <label className="flex items-start gap-3 p-4 rounded-xl bg-[#EAEEDF]/60 border border-[#C9D2BE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.cookApproved}
                    onChange={(e) =>
                      updateDraft(draft.localId, { cookApproved: e.target.checked })
                    }
                    className="mt-0.5 w-4 h-4 accent-[#536649]"
                  />
                  <span className="text-xs sm:text-sm text-[#292E25]">
                    I have reviewed this AI-generated listing and confirmed the SGD price, portion count, allergens, and collection details are accurate.
                  </span>
                </label>

                {draft.error && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[#F4E8E4] border border-[#DFBFB5] text-xs font-medium text-[#8A4533]"
                  >
                    {draft.error}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#E3E9DC]">
                  <button
                    type="button"
                    disabled={draft.saving}
                    onClick={() => handleSaveDraft(draft, false)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C9D2BE] bg-[#FCFBF6] text-[#292E25] text-sm font-medium hover:bg-[#EAEEDF] disabled:opacity-50 cursor-pointer"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={draft.saving}
                    onClick={() => handleSaveDraft(draft, true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#536649] text-[#F6F3E9] text-sm font-medium hover:bg-[#44543C] disabled:opacity-50 cursor-pointer"
                  >
                    {draft.saving ? 'Saving...' : 'Approve & Publish to Menu'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
