export type DishCategory = 'Mains' | 'Noodles & Rice' | 'Soups' | 'Kueh & Sides';

export const DISH_CATEGORIES: DishCategory[] = [
  'Mains',
  'Noodles & Rice',
  'Soups',
  'Kueh & Sides',
];

export type OrderStatus = 'confirmed' | 'preparing' | 'ready' | 'collected' | 'cancelled';

export interface Dish {
  id: string;
  name: string;
  description: string;
  category: DishCategory;
  priceCents: number;
  totalPortions: number;
  remainingPortions: number;
  portionUnit: string;
  collectionWindow: string;
  collectionLocation: string;
  allergens: string;
  dietaryNotes: string;
  imageUrl: string;
  published: boolean;
  aiExtracted: boolean;
  aiConfirmedByCook: boolean;
  lastOrderId: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DishFormInput {
  name: string;
  description: string;
  category: DishCategory;
  priceCents: number;
  totalPortions: number;
  remainingPortions: number;
  portionUnit: string;
  collectionWindow: string;
  collectionLocation: string;
  allergens: string;
  dietaryNotes: string;
  imageUrl: string;
  published: boolean;
  aiExtracted: boolean;
  aiConfirmedByCook: boolean;
}

export interface Order {
  id: string;
  orderCode: string;
  dishId: string;
  dishName: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  customerName: string;
  customerContact: string;
  collectionWindow: string;
  collectionLocation: string;
  notes: string;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface KitchenProfile {
  cookName: string;
  neighbourhood: string;
  defaultCollectionLocation: string;
  defaultCollectionWindow: string;
  kitchenNote: string;
  updatedAt?: unknown;
}

export interface CartItem {
  dish: Dish;
  quantity: number;
}

export interface CustomerReceiptItem {
  orderId: string;
  dishId: string;
  dishName: string;
  quantity: number;
  portionUnit: string;
  unitPriceCents: number;
  totalCents: number;
  collectionWindow: string;
  collectionLocation: string;
}

export interface CustomerReceipt {
  orderCode: string;
  customerName: string;
  customerContact: string;
  notes: string;
  totalCents: number;
  createdAtIso: string;
  items: CustomerReceiptItem[];
}

export interface ExtractedDishDraft {
  name: string;
  description: string;
  category: DishCategory;
  priceSgd: number | null;
  totalPortions: number | null;
  portionUnit: string | null;
  collectionWindow: string | null;
  collectionLocation: string | null;
  allergens: string | null;
  dietaryNotes: string | null;
  missingFields: string[];
  confirmationQuestions: string[];
  confidenceNote: string;
}
