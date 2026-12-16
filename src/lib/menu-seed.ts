import { MENU_NAME_TA, SECTION_NAME_TA } from './translations';
import type { ComboBundle, DietaryType, MenuItem, ShopSettings } from './types';

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: 'SPICE KITCHEN',
  tagline: 'Fresh Chai, Filter Coffee, Mumbai Chaats & Hot Counter Bites',
  address:
    'No.36, Dr Ambedkar Salai Pozhichalur, First Main Rd, near VIJAYAKUMAR GAS AGENCY, Pammal, Tambaram, Tamil Nadu 600075',
  landmark: 'Near Vijayakumar Gas Agency, Pozhichalur Main Rd, Pammal',
  phone: '+91 99588 24308',
  whatsappNumber: '+91 99588 24308',
  googleMapsUrl:
    'https://maps.google.com/?q=No.36+Dr+Ambedkar+Salai+Pozhichalur+First+Main+Rd+Pammal+Chennai+600075',
  fssaiNumber: '',
  openHours: '6:30 AM – 10:30 PM Daily',
  gstRate: 0,
  gstin: '',
  upiId: 'spicekitchen@upi',
  googleReviewUrl: '',
  heroBanner: 'Freshly Brewed Chai & Crispy Chaats — Order Straight from Our Counter Tablet!',
  voiceEnabled: true,
  voiceLocale: 'en-IN',
  voiceTemplate:
    'Attention please! Token {token} for {customerName} is ready at the counter. Thank you!',
  voiceRate: 0.95,
  tamilReceipts: true,
  parcelChargeEnabled: false,
  parcelChargePerOrder: 10,
  sectionSchedules: {},
  aggregatorCommissionPct: 24,
  paperWidth: '58mm',
  receiptCopies: 1,
  autoPrintKotOnKioskOrder: false,
  printerMode: 'browser',
  staffPin: '1234',
  ownerPin: '4321',
  requirePin: true,
  posPresets: [
    {
      id: 'preset-2-masala',
      label: '2x Masala Tea (Low Sugar)',
      items: [{ name: 'Masala Tea', qty: 2, notes: ['Low Sugar'] }],
    },
    {
      id: 'preset-chai-vadapav',
      label: 'Chai + Vada Pav Combo',
      items: [
        { name: 'Masala Tea', qty: 1, notes: [] },
        { name: 'Vada Pav', qty: 1, notes: [] },
      ],
    },
    {
      id: 'preset-2-filter-coffee',
      label: '2x Filter Coffee (Strong)',
      items: [{ name: 'Pure Filter Coffee', qty: 2, notes: ['Strong'] }],
    },
  ],
};

interface SeedRow {
  section: string;
  name: string;
  price: number;
  verificationNote?: string;
  dietary?: DietaryType;
  isAddon?: boolean;
  featured?: boolean;
}

const RAW_MENU: SeedRow[] = [
  // Veggie Bites & Fries
  { section: 'Veggie Bites & Fries', name: 'Veg Nuggets', price: 80, verificationNote: 'Name partly hidden by glare - verify' },
  { section: 'Veggie Bites & Fries', name: 'Veg Cheese Balls', price: 90, verificationNote: 'Name partly hidden by glare - verify' },
  { section: 'Veggie Bites & Fries', name: 'Veg Pop Corn', price: 99, verificationNote: 'Name partly hidden by glare - verify' },
  { section: 'Veggie Bites & Fries', name: 'Paneer Rolls', price: 80, verificationNote: 'Name partly hidden by glare - least certain' },
  { section: 'Veggie Bites & Fries', name: 'Cheese Corn Nuggets', price: 99 },
  { section: 'Veggie Bites & Fries', name: 'Classic French Fries', price: 70 },
  { section: 'Veggie Bites & Fries', name: 'Peri Peri Fries', price: 80, featured: true },
  { section: 'Veggie Bites & Fries', name: 'Cheese Juicy French Fries', price: 90 },

  // Non-Veg Bites & Burgers
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Nugget', price: 99, dietary: 'non-veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Cheese Balls', price: 99, dietary: 'non-veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Popcorn', price: 90, dietary: 'non-veg', featured: true },
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Rolls', price: 90, dietary: 'non-veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Veg Burger', price: 90, dietary: 'veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Paneer Burger', price: 100, dietary: 'veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Burger', price: 110, dietary: 'non-veg' },
  { section: 'Non-Veg Bites & Burgers', name: 'Chicken Peri Peri Burger', price: 120, dietary: 'non-veg' },

  // Pizza
  { section: 'Pizza', name: 'Veg Cheese Pizza', price: 120 },
  { section: 'Pizza', name: 'Margherita Pizza', price: 110 },
  { section: 'Pizza', name: 'Corn Cheese Pizza', price: 130 },
  { section: 'Pizza', name: 'Paneer Tikka Pizza', price: 140, featured: true },
  { section: 'Pizza', name: 'Chicken Tikka Pizza', price: 150, dietary: 'non-veg' },

  // Mumbai Spl. Chaat
  { section: 'Mumbai Spl. Chaat', name: 'Pani Puri', price: 35, featured: true },
  { section: 'Mumbai Spl. Chaat', name: 'Sev Puri', price: 50 },
  { section: 'Mumbai Spl. Chaat', name: 'Cheese Puri', price: 60 },
  { section: 'Mumbai Spl. Chaat', name: 'Dahi Puri', price: 60 },
  { section: 'Mumbai Spl. Chaat', name: 'Bhel Puri', price: 50 },
  { section: 'Mumbai Spl. Chaat', name: 'Papdi Chaat', price: 50 },
  { section: 'Mumbai Spl. Chaat', name: 'Corn Bhel Puri', price: 60 },
  { section: 'Mumbai Spl. Chaat', name: 'Vada Pav', price: 60, featured: true },
  { section: 'Mumbai Spl. Chaat', name: 'Mumbai Sandwich', price: 60, verificationNote: 'Name partly obscured - verify' },

  // Flavoured Milks
  { section: 'Flavoured Milks', name: 'Rose Milk', price: 60, featured: true },
  { section: 'Flavoured Milks', name: 'Badam Milk', price: 60 },
  { section: 'Flavoured Milks', name: 'Cold Boost', price: 60, verificationNote: 'Name partly obscured - verify' },

  // Thick Shakes
  { section: 'Thick Shakes', name: 'Spl. Cold Coffee', price: 75, featured: true },
  { section: 'Thick Shakes', name: 'Vanilla Shake', price: 75 },
  { section: 'Thick Shakes', name: 'Chocolate Shake', price: 80 },
  { section: 'Thick Shakes', name: 'Oreo Shake', price: 85, featured: true },
  { section: 'Thick Shakes', name: 'Strawberry Shake', price: 80 },
  { section: 'Thick Shakes', name: 'Butterscotch Shake', price: 80 },
  { section: 'Thick Shakes', name: 'Mango Milk Shake', price: 80 },

  // Mojitos
  { section: 'Mojitos', name: 'Virgin Mojito', price: 70 },
  { section: 'Mojitos', name: 'Strawberry Mojito', price: 80 },
  { section: 'Mojitos', name: 'Blueberry Mojito', price: 80 },
  { section: 'Mojitos', name: 'Blue Sky Mojito', price: 80, featured: true },

  // Fresh Juices
  { section: 'Fresh Juices', name: 'Apple', price: 70 },
  { section: 'Fresh Juices', name: 'Orange', price: 70 },
  { section: 'Fresh Juices', name: 'Pomegranate', price: 70 },
  { section: 'Fresh Juices', name: 'Mosambi', price: 60 },
  { section: 'Fresh Juices', name: 'Pineapple', price: 60 },
  { section: 'Fresh Juices', name: 'Fig', price: 60 },
  { section: 'Fresh Juices', name: 'Watermelon', price: 60, featured: true },
  { section: 'Fresh Juices', name: 'Mango', price: 60 },
  { section: 'Fresh Juices', name: 'Lemon Juice', price: 40 },
  { section: 'Fresh Juices', name: 'Lemon Soda', price: 40, verificationNote: 'Last digit cut off - verify' },

  // Sandwiches - Veg & Toast
  { section: 'Sandwiches - Veg & Toast', name: 'Veg Sandwich', price: 60 },
  { section: 'Sandwiches - Veg & Toast', name: 'Corn Sandwich', price: 75 },
  { section: 'Sandwiches - Veg & Toast', name: 'Paneer Sandwich', price: 80 },
  { section: 'Sandwiches - Veg & Toast', name: 'Paneer Tikka Sandwich', price: 90 },
  { section: 'Sandwiches - Veg & Toast', name: 'Extra Cheese', price: 15, verificationNote: 'Add-on (+₹15)', isAddon: true },
  { section: 'Sandwiches - Veg & Toast', name: 'Butter Toast', price: 90, verificationNote: 'Price smudged, may not be 90 - verify' },
  { section: 'Sandwiches - Veg & Toast', name: 'Chilli Cheese Toast', price: 65 },
  { section: 'Sandwiches - Veg & Toast', name: 'Garlic Cheese Bread', price: 65 },

  // Non-Veg Sandwiches
  { section: 'Non-Veg Sandwiches', name: 'Egg Sandwich', price: 80, dietary: 'egg' },
  { section: 'Non-Veg Sandwiches', name: 'Chicken Tikka Sandwich', price: 90, dietary: 'non-veg' },
  { section: 'Non-Veg Sandwiches', name: 'Chicken Tikka Cheese', price: 95, dietary: 'non-veg' },
  { section: 'Non-Veg Sandwiches', name: 'Fried Chicken Sandwich', price: 95, dietary: 'non-veg' },
  { section: 'Non-Veg Sandwiches', name: 'Peri Peri Fried Chicken', price: 99, dietary: 'non-veg' },

  // Bread Omelette & Maggi
  { section: 'Bread Omelette & Maggi', name: 'Classic Bread Omelette', price: 55, dietary: 'egg', featured: true },
  { section: 'Bread Omelette & Maggi', name: 'Cheese Bread Omelette', price: 65, dietary: 'egg' },
  { section: 'Bread Omelette & Maggi', name: 'Masala Bread Omelette', price: 65, dietary: 'egg' },
  { section: 'Bread Omelette & Maggi', name: 'Classic Maggi', price: 45 },
  { section: 'Bread Omelette & Maggi', name: 'Veg Maggi', price: 50 },
  { section: 'Bread Omelette & Maggi', name: 'Egg Maggi', price: 60, dietary: 'egg' },

  // Momos & Wraps
  { section: 'Momos & Wraps', name: 'Classic Veg Mix Momos', price: 80 },
  { section: 'Momos & Wraps', name: 'Paneer Momos', price: 90 },
  { section: 'Momos & Wraps', name: 'Chicken Momos', price: 90, dietary: 'non-veg', featured: true },
  { section: 'Momos & Wraps', name: 'Fried Momos Add-on', price: 10, verificationNote: 'Add-on', isAddon: true },
  { section: 'Momos & Wraps', name: 'Classic Veg Wrap', price: 80 },
  { section: 'Momos & Wraps', name: 'Paneer Tikka Roll', price: 90 },
  { section: 'Momos & Wraps', name: 'Chicken Tikka Roll', price: 90, dietary: 'non-veg' },
  { section: 'Momos & Wraps', name: 'Chicken Loaded Wrap', price: 120, dietary: 'non-veg' },

  // Tea
  { section: 'Tea', name: 'Spl. Tea', price: 20, featured: true },
  { section: 'Tea', name: 'Black Tea', price: 20 },
  { section: 'Tea', name: 'Ginger Tea', price: 25, featured: true },
  { section: 'Tea', name: 'Masala Tea', price: 25, featured: true },
  { section: 'Tea', name: 'Cardamom Tea', price: 25 },
  { section: 'Tea', name: 'Sukku Tea', price: 25 },
  { section: 'Tea', name: 'Fresh Lemon Tea', price: 25 },
  { section: 'Tea', name: 'Green Tea', price: 25 },
  { section: 'Tea', name: 'Hibiscus Rose Tea', price: 30 },

  // Coffee
  { section: 'Coffee', name: 'Pure Filter Coffee', price: 30, featured: true },
  { section: 'Coffee', name: 'Black Coffee', price: 20 },
  { section: 'Coffee', name: 'Regular Coffee', price: 25 },
  { section: 'Coffee', name: 'Sukku Coffee', price: 25 },
  { section: 'Coffee', name: 'Hazelnut Coffee', price: 30 },
  { section: 'Coffee', name: 'Butterscotch Coffee', price: 30 },
  { section: 'Coffee', name: 'French Vanilla', price: 30 },

  // Hot Drinks & Milo
  { section: 'Hot Drinks & Milo', name: 'Milk', price: 20 },
  { section: 'Hot Drinks & Milo', name: 'Sukku Milk', price: 25 },
  { section: 'Hot Drinks & Milo', name: 'Boost', price: 30 },
  { section: 'Hot Drinks & Milo', name: 'Horlicks', price: 30 },
  { section: 'Hot Drinks & Milo', name: 'Hot Badam Drink', price: 30 },
  { section: 'Hot Drinks & Milo', name: 'Hot Milo', price: 40 },
  { section: 'Hot Drinks & Milo', name: 'Cold Milo', price: 80 },

  // Soups
  { section: 'Soups', name: 'Hot & Sour Soup', price: 40 },
  { section: 'Soups', name: 'Mixed Veg Soup', price: 40 },
  { section: 'Soups', name: 'Sweet Corn Veg Soup', price: 40 },
  { section: 'Soups', name: 'Sweet Corn Chicken Soup', price: 50, dietary: 'non-veg' },
];

export const SECTION_ORDER = [
  'Tea',
  'Coffee',
  'Hot Drinks & Milo',
  'Mumbai Spl. Chaat',
  'Veggie Bites & Fries',
  'Non-Veg Bites & Burgers',
  'Pizza',
  'Sandwiches - Veg & Toast',
  'Non-Veg Sandwiches',
  'Bread Omelette & Maggi',
  'Momos & Wraps',
  'Thick Shakes',
  'Flavoured Milks',
  'Mojitos',
  'Fresh Juices',
  'Soups',
];

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function createSeedMenu(): MenuItem[] {
  return RAW_MENU.map((row, index) => {
    const isVerifyNote =
      typeof row.verificationNote === 'string' &&
      (row.verificationNote.toLowerCase().includes('verify') ||
        row.verificationNote.toLowerCase().includes('least certain'));

    const upsellForSections =
      row.name === 'Vada Pav' ||
      row.name === 'Classic Bread Omelette' ||
      row.name === 'Peri Peri Fries'
        ? ['Tea', 'Coffee']
        : undefined;

    const addonSections =
      row.name === 'Extra Cheese'
        ? ['Sandwiches - Veg & Toast', 'Non-Veg Sandwiches', 'Pizza', 'Non-Veg Bites & Burgers']
        : row.name === 'Fried Momos Add-on'
        ? ['Momos & Wraps']
        : undefined;

    return {
      id: `item-${index + 1}-${slugify(row.name)}`,
      section: row.section,
      sectionTa: SECTION_NAME_TA[row.section],
      name: row.name,
      nameTa: MENU_NAME_TA[row.name],
      price: row.price,
      costPrice: null,
      dailyStock: null,
      remainingStock: null,
      dietary: row.dietary ?? 'veg',
      isAddon: Boolean(row.isAddon),
      available: true,
      featured: Boolean(row.featured),
      verificationNote: row.verificationNote ?? null,
      verified: !isVerifyNote,
      sortOrder: index + 1,
      upsellForSections,
      addonSections,
    };
  });
}

export const QUICK_NOTE_CHIPS_BY_SECTION: Record<string, string[]> = {
  Tea: ['No Sugar', 'Low Sugar', 'Extra Sugar', 'Strong', 'Less Milk', 'Ginger Extra', 'Parcel'],
  Coffee: ['No Sugar', 'Low Sugar', 'Strong', 'Less Milk', 'Extra Hot', 'Parcel'],
  'Hot Drinks & Milo': ['No Sugar', 'Low Sugar', 'Extra Hot', 'Less Ice', 'No Ice', 'Parcel'],
  'Flavoured Milks': ['Low Sugar', 'No Sugar', 'With Ice', 'Low Ice', 'No Ice', 'Parcel'],
  'Thick Shakes': ['Low Sugar', 'With Ice', 'Low Ice', 'No Ice', 'Less Thick', 'Parcel'],
  Mojitos: ['With Ice', 'Low Ice', 'No Ice', 'Less Sugar', 'Extra Mint', 'Parcel'],
  'Fresh Juices': ['No Sugar', 'Low Sugar', 'With Ice', 'Low Ice', 'No Ice', 'No Salt', 'Parcel'],
  'Mumbai Spl. Chaat': ['Less Spicy', 'Extra Spicy', 'No Onion', 'Extra Sev', 'Less Sweet Chutney', 'Parcel'],
  Soups: ['Extra Pepper', 'Less Salt', 'Extra Hot', 'No Garlic', 'Parcel'],
  default: ['Less Spicy', 'Extra Spicy', 'Extra Cheese', 'No Onion', 'No Mayo', 'Parcel'],
};

export function getQuickNoteChips(section: string): string[] {
  return QUICK_NOTE_CHIPS_BY_SECTION[section] ?? QUICK_NOTE_CHIPS_BY_SECTION.default;
}

export const BEVERAGE_SECTIONS = new Set([
  'Tea',
  'Coffee',
  'Hot Drinks & Milo',
  'Flavoured Milks',
  'Thick Shakes',
  'Mojitos',
  'Fresh Juices',
]);

export function isBeverageSection(section: string): boolean {
  return BEVERAGE_SECTIONS.has(section);
}

export function createSeedCombos(): ComboBundle[] {
  return [
    {
      id: 'combo-pammal-evening',
      name: 'Pammal Evening Chai + Vada Pav Combo',
      nameTa: 'பம்மல் மாலை மசாலா டீ + வடா பாவ் காம்போ',
      description: '1 Masala Tea + 1 Hot Mumbai Vada Pav (Save ₹10)',
      items: [
        { name: 'Masala Tea', qty: 1 },
        { name: 'Vada Pav', qty: 1 },
      ],
      price: 75,
      originalPrice: 85,
      active: true,
      featured: true,
    },
    {
      id: 'combo-coffee-omelette',
      name: 'Filter Coffee + Classic Bread Omelette',
      nameTa: 'ஃபில்டர் காபி + கிளாசிக் பிரெட் ஆம்லெட்',
      description: '1 Pure Filter Coffee + 1 Classic Bread Omelette (Save ₹10)',
      items: [
        { name: 'Pure Filter Coffee', qty: 1 },
        { name: 'Classic Bread Omelette', qty: 1 },
      ],
      price: 75,
      originalPrice: 85,
      active: true,
      featured: true,
    },
  ];
}

