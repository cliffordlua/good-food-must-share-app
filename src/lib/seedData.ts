import type { Dish, DishFormInput, KitchenProfile } from '../types/kitchen';

export const HERO_KITCHEN_IMAGE = '/src/assets/images/hero_edward_kitchen_1796440173909.jpg';

export const DEFAULT_KITCHEN_PROFILE: KitchenProfile = {
  cookName: 'Edward Tan',
  neighbourhood: 'Heartland Crescent Home Kitchen (Demo)',
  defaultCollectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
  defaultCollectionWindow: 'Today, 5:30 PM – 7:00 PM',
  kitchenNote:
    'Freshly cooked in small batches from our family kitchen. Please bring your own carrier bag where possible, and pay via PayNow upon collection.',
};

export const DEMO_DISH_INPUTS: DishFormInput[] = [
  {
    name: 'Braised Soy Sauce Pork Belly (Tau Eu Bak)',
    description:
      'Slow-simmered pork belly in dark aged soy, star anise, and shiitake mushrooms until tender, served with two braised kampong eggs.',
    category: 'Mains',
    priceCents: 1400,
    totalPortions: 12,
    remainingPortions: 7,
    portionUnit: 'portion',
    collectionWindow: 'Today, 5:30 PM – 7:00 PM',
    collectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
    allergens: 'Soy, Wheat (Dark Soy Sauce), Egg',
    dietaryNotes: 'Contains pork',
    imageUrl: '/src/assets/images/dish_tau_eu_bak_1796440175735.jpg',
    published: true,
    aiExtracted: false,
    aiConfirmedByCook: true,
  },
  {
    name: 'Peranakan Nyonya Laksa Lemak',
    description:
      'Fragrant stone-ground rempah simmered in fresh coconut milk with thick rice noodles, poached prawns, tau pok, fishcake, soft-boiled egg, and house sambal.',
    category: 'Noodles & Rice',
    priceCents: 1150,
    totalPortions: 10,
    remainingPortions: 3,
    portionUnit: 'bowl',
    collectionWindow: 'Today, 5:30 PM – 7:00 PM',
    collectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
    allergens: 'Crustacean Shellfish (Prawns, Belacan), Fish, Soy, Egg',
    dietaryNotes: 'No pork, no lard (gravy packed separately)',
    imageUrl: '/src/assets/images/dish_nyonya_laksa_1796440175320.jpg',
    published: true,
    aiExtracted: false,
    aiConfirmedByCook: true,
  },
  {
    name: 'Claypot Nyonya Curry Chicken',
    description:
      'Bone-in chicken thighs and creamy yellow potatoes braised gently with freshly pounded lemongrass, candlenut, galangal, and curry leaves. Pairs well with steamed rice.',
    category: 'Mains',
    priceCents: 1300,
    totalPortions: 8,
    remainingPortions: 5,
    portionUnit: 'portion',
    collectionWindow: 'Today, 6:00 PM – 7:30 PM',
    collectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
    allergens: 'Tree Nuts (Candlenut), Shrimp Paste (Belacan)',
    dietaryNotes: 'No pork, no lard',
    imageUrl: '/src/assets/images/dish_curry_chicken_1796440175076.jpg',
    published: true,
    aiExtracted: false,
    aiConfirmedByCook: true,
  },
  {
    name: 'Double-Boiled Lotus Root & Peanut Soup',
    description:
      'Comforting four-hour slow-boiled broth with crisp lotus root, skin-on peanuts, red dates, and meaty pork ribs—naturally sweet and light on oil.',
    category: 'Soups',
    priceCents: 950,
    totalPortions: 10,
    remainingPortions: 4,
    portionUnit: 'container (750ml)',
    collectionWindow: 'Today, 5:30 PM – 7:00 PM',
    collectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
    allergens: 'Peanuts',
    dietaryNotes: 'Contains pork',
    imageUrl: '/src/assets/images/dish_lotus_soup_1796440175834.jpg',
    published: true,
    aiExtracted: false,
    aiConfirmedByCook: true,
  },
  {
    name: 'Steamed Pandan Kueh Salat & Lapis Box',
    description:
      'Hand-pressed butterfly-pea & pandan custard over fragrant coconut glutinous rice alongside nine-layer steamed kueh lapis.',
    category: 'Kueh & Sides',
    priceCents: 800,
    totalPortions: 8,
    remainingPortions: 0,
    portionUnit: 'box of 6 pieces',
    collectionWindow: 'Today, 4:30 PM – 6:30 PM',
    collectionLocation: 'Blk 999 Demo Crescent, Lift Lobby A',
    allergens: 'Egg, Coconut',
    dietaryNotes: 'Vegetarian friendly',
    imageUrl: '/src/assets/images/dish_pandan_kueh_1796440176344.jpg',
    published: true,
    aiExtracted: false,
    aiConfirmedByCook: true,
  },
];

export const PREVIEW_ONLY_DISHES: Dish[] = DEMO_DISH_INPUTS.map((item, idx) => ({
  id: `preview-dish-${idx + 1}`,
  ...item,
  lastOrderId: '',
  createdBy: 'preview',
}));

export const SAMPLE_WHATSAPP_ANNOUNCEMENTS = [
  {
    label: 'Complete WhatsApp post',
    text: `Good afternoon neighbours! 🍲 Cooking a small batch of Grandmother's Braised Vinegar Pork Trotters tonight—slow cooked with black sweet vinegar, bentong ginger and hard boiled eggs.
Only 10 portions available! S$15 per portion.
Contains pork, egg & soy.
Self-collect today 6pm–7.30pm at Blk 999 Demo Crescent Lift Lobby A. PM me to chope!`,
  },
  {
    label: 'Incomplete post (tests AI follow-up)',
    text: `Hey everyone, just finished steaming fresh Pandan Chiffon & Kueh Bingka this afternoon! Smells amazing in the kitchen right now. Let me know if you want to grab some for tea time later 😊`,
  },
];
