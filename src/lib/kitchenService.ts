import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateOrderCode } from './formatters';
import { DEFAULT_KITCHEN_PROFILE, DEMO_DISH_INPUTS } from './seedData';
import type {
  CartItem,
  CustomerReceipt,
  CustomerReceiptItem,
  Dish,
  DishFormInput,
  ExtractedDishDraft,
  KitchenProfile,
  Order,
  OrderStatus,
} from '../types/kitchen';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function sanitizeDishPayload(input: DishFormInput, uid: string, isCreate: boolean) {
  const totalPortions = Math.max(1, Math.min(500, Math.round(Number(input.totalPortions) || 1)));
  const remainingPortions = Math.max(
    0,
    Math.min(totalPortions, Math.round(Number(input.remainingPortions) || 0)),
  );
  const priceCents = Math.max(0, Math.min(50000, Math.round(Number(input.priceCents) || 0)));

  const base = {
    name: clampString(input.name || 'Untitled Dish', 120),
    description: clampString(input.description || 'Home-cooked dish from Edward’s kitchen.', 1000),
    category: input.category,
    priceCents,
    totalPortions,
    remainingPortions,
    portionUnit: clampString(input.portionUnit || 'portion', 40),
    collectionWindow: clampString(input.collectionWindow || '', 120),
    collectionLocation: clampString(input.collectionLocation || '', 160),
    allergens: clampString(input.allergens || '', 240),
    dietaryNotes: clampString(input.dietaryNotes || '', 120),
    imageUrl: clampString(input.imageUrl || '', 180000),
    published: Boolean(input.published),
    aiExtracted: Boolean(input.aiExtracted),
    aiConfirmedByCook: Boolean(input.aiConfirmedByCook),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      lastOrderId: '',
      createdBy: uid,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export function subscribePublishedDishes(
  onData: (dishes: Dish[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const path = 'dishes';
  const q = query(collection(db, path), where('published', '==', true), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Dish, 'id'>),
      }));
      list.sort((a, b) => {
        if (a.remainingPortions > 0 && b.remainingPortions === 0) return -1;
        if (a.remainingPortions === 0 && b.remainingPortions > 0) return 1;
        return a.name.localeCompare(b.name);
      });
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeAllDishesAdmin(
  onData: (dishes: Dish[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const path = 'dishes';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Dish, 'id'>),
      }));
      list.sort((a, b) => Number(b.published) - Number(a.published) || a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeOrdersAdmin(
  onData: (orders: Order[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const path = 'orders';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Order, 'id'>),
      }));
      onData(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export function subscribeKitchenProfile(
  onData: (profile: KitchenProfile) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ref = doc(db, 'kitchenSettings', 'profile');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        onData(snap.data() as KitchenProfile);
      } else {
        onData(DEFAULT_KITCHEN_PROFILE);
      }
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, 'kitchenSettings/profile');
      } catch (wrapped) {
        if (onError) onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function saveDish(
  input: DishFormInput,
  uid: string,
  existingDishId?: string,
): Promise<string> {
  if (existingDishId) {
    const path = `dishes/${existingDishId}`;
    try {
      await updateDoc(doc(db, 'dishes', existingDishId), sanitizeDishPayload(input, uid, false));
      return existingDishId;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    const newRef = doc(collection(db, 'dishes'));
    const path = `dishes/${newRef.id}`;
    try {
      await setDoc(newRef, sanitizeDishPayload(input, uid, true));
      return newRef.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }
}

export async function updateDishStockAndPublish(
  dishId: string,
  updates: { remainingPortions?: number; totalPortions?: number; published?: boolean; aiConfirmedByCook?: boolean },
): Promise<void> {
  const path = `dishes/${dishId}`;
  try {
    await updateDoc(doc(db, 'dishes', dishId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteDish(dishId: string): Promise<void> {
  const path = `dishes/${dishId}`;
  try {
    await deleteDoc(doc(db, 'dishes', dishId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveKitchenProfile(profile: KitchenProfile): Promise<void> {
  const path = 'kitchenSettings/profile';
  try {
    await setDoc(doc(db, 'kitchenSettings', 'profile'), {
      cookName: clampString(profile.cookName, 80),
      neighbourhood: clampString(profile.neighbourhood, 120),
      defaultCollectionLocation: clampString(profile.defaultCollectionLocation, 160),
      defaultCollectionWindow: clampString(profile.defaultCollectionWindow, 120),
      kitchenNote: clampString(profile.kitchenNote, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function placeOrderTransaction(
  cartItems: CartItem[],
  customer: { name: string; contact: string; notes: string },
): Promise<CustomerReceipt> {
  if (cartItems.length === 0) {
    throw new Error('Your order bag is empty.');
  }
  if (cartItems.length > 10) {
    throw new Error('Please place orders for up to 10 dishes at a time.');
  }

  const orderCode = generateOrderCode();
  const cleanName = clampString(customer.name, 80);
  const cleanContact = clampString(customer.contact, 40);
  const cleanNotes = clampString(customer.notes, 240);

  if (!cleanName || cleanContact.length < 4) {
    throw new Error('Please enter your name and mobile/WhatsApp contact number.');
  }

  try {
    const receiptItems = await runTransaction(db, async (tx) => {
      const dishSnapshots = await Promise.all(
        cartItems.map((item) => tx.get(doc(db, 'dishes', item.dish.id))),
      );

      const preparedWrites: Array<{
        orderId: string;
        dishId: string;
        dishName: string;
        quantity: number;
        portionUnit: string;
        unitPriceCents: number;
        totalCents: number;
        collectionWindow: string;
        collectionLocation: string;
        nextRemaining: number;
      }> = [];

      for (let i = 0; i < cartItems.length; i += 1) {
        const item = cartItems[i];
        const snap = dishSnapshots[i];

        if (!snap.exists()) {
          throw new Error(`"${item.dish.name}" is no longer on today's menu.`);
        }

        const freshDish = snap.data() as Omit<Dish, 'id'>;
        if (!freshDish.published) {
          throw new Error(`"${freshDish.name}" is currently unavailable.`);
        }
        if (item.quantity < 1 || item.quantity > 20) {
          throw new Error(`Invalid quantity selected for "${freshDish.name}".`);
        }
        if (freshDish.remainingPortions <= 0) {
          throw new Error(`Sorry, "${freshDish.name}" just sold out!`);
        }
        if (freshDish.remainingPortions < item.quantity) {
          throw new Error(
            `Only ${freshDish.remainingPortions} ${freshDish.portionUnit} of "${freshDish.name}" left.`,
          );
        }

        const orderRef = doc(collection(db, 'orders'));
        const unitPriceCents = freshDish.priceCents;
        const totalCents = unitPriceCents * item.quantity;

        preparedWrites.push({
          orderId: orderRef.id,
          dishId: snap.id,
          dishName: freshDish.name,
          quantity: item.quantity,
          portionUnit: freshDish.portionUnit,
          unitPriceCents,
          totalCents,
          collectionWindow: freshDish.collectionWindow,
          collectionLocation: freshDish.collectionLocation,
          nextRemaining: freshDish.remainingPortions - item.quantity,
        });
      }

      for (const entry of preparedWrites) {
        const orderRef = doc(db, 'orders', entry.orderId);
        const dishRef = doc(db, 'dishes', entry.dishId);

        tx.set(orderRef, {
          orderCode,
          dishId: entry.dishId,
          dishName: entry.dishName,
          quantity: entry.quantity,
          unitPriceCents: entry.unitPriceCents,
          totalCents: entry.totalCents,
          customerName: cleanName,
          customerContact: cleanContact,
          collectionWindow: entry.collectionWindow,
          collectionLocation: entry.collectionLocation,
          notes: cleanNotes,
          status: 'confirmed',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(dishRef, {
          remainingPortions: entry.nextRemaining,
          lastOrderId: entry.orderId,
          updatedAt: serverTimestamp(),
        });
      }

      return preparedWrites.map<CustomerReceiptItem>((entry) => ({
        orderId: entry.orderId,
        dishId: entry.dishId,
        dishName: entry.dishName,
        quantity: entry.quantity,
        portionUnit: entry.portionUnit,
        unitPriceCents: entry.unitPriceCents,
        totalCents: entry.totalCents,
        collectionWindow: entry.collectionWindow,
        collectionLocation: entry.collectionLocation,
      }));
    });

    const grandTotal = receiptItems.reduce((sum, item) => sum + item.totalCents, 0);
    return {
      orderCode,
      customerName: cleanName,
      customerContact: cleanContact,
      notes: cleanNotes,
      totalCents: grandTotal,
      createdAtIso: new Date().toISOString(),
      items: receiptItems,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.startsWith('Sorry,') ||
        err.message.startsWith('Only ') ||
        err.message.includes('no longer on') ||
        err.message.includes('currently unavailable'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, 'orders');
  }
}

export async function updateOrderStatus(
  order: Order,
  newStatus: OrderStatus,
  restoreStockOnCancel: boolean,
): Promise<void> {
  const path = `orders/${order.id}`;
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const dishRef = doc(db, 'dishes', order.dishId);

      const shouldRestore =
        restoreStockOnCancel && newStatus === 'cancelled' && order.status !== 'cancelled';

      if (shouldRestore) {
        const dishSnap = await tx.get(dishRef);
        if (dishSnap.exists()) {
          const dishData = dishSnap.data() as Omit<Dish, 'id'>;
          const restored = Math.min(
            dishData.totalPortions,
            dishData.remainingPortions + order.quantity,
          );
          tx.update(dishRef, {
            remainingPortions: restored,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(orderRef, {
        status: newStatus,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function seedDemoKitchen(uid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    DEMO_DISH_INPUTS.forEach((dishInput, index) => {
      const ref = doc(db, 'dishes', `demo-dish-${index + 1}`);
      batch.set(ref, sanitizeDishPayload(dishInput, uid, true));
    });

    const profileRef = doc(db, 'kitchenSettings', 'profile');
    batch.set(profileRef, {
      ...DEFAULT_KITCHEN_PROFILE,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'dishes');
  }
}

export async function verifyAdminSession(
  idToken: string,
): Promise<{ authorized: boolean; email: string | null }> {
  const res = await fetch('/api/auth/verify-admin', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const data = (await res.json()) as { authorized?: boolean; email?: string | null; error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to verify kitchen owner access.');
  }
  return {
    authorized: Boolean(data.authorized),
    email: data.email ?? null,
  };
}

export async function extractDishesWithGemini(
  idToken: string,
  payload: {
    announcementText: string;
    imageBase64?: string;
    imageMimeType?: string;
  },
): Promise<ExtractedDishDraft[]> {
  let res: Response;
  try {
    res = await fetch('/api/gemini/extract-dish', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      'Unable to reach the server right now. Your announcement text and photo have been kept—please check your connection and try again.',
    );
  }

  let data: { dishes?: ExtractedDishDraft[]; error?: string } | null = null;
  try {
    data = (await res.json()) as { dishes?: ExtractedDishDraft[]; error?: string };
  } catch {
    data = null;
  }

  if (!res.ok) {
    if (data?.error) {
      throw new Error(data.error);
    }
    if (res.status === 503 || res.status === 429) {
      throw new Error(
        'Our AI Menu Assistant is temporarily busy due to high demand. Your announcement text and photo are still here—please try again in a few moments.',
      );
    }
    throw new Error(
      'Unable to draft your menu listing right now. Your text and photo have been kept—please try again shortly.',
    );
  }

  return Array.isArray(data?.dishes) ? data.dishes : [];
}
