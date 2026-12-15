import type { AppLang, DietaryType, MenuItem, Order, OrderStatus, SectionWindow } from './types';

export const SECTION_NAME_TA: Record<string, string> = {
  Tea: 'டீ வகைகள்',
  Coffee: 'காபி வகைகள்',
  'Hot Drinks & Milo': 'சூடான பானங்கள் & மைலோ',
  'Mumbai Spl. Chaat': 'மும்பை ஸ்பெஷல் சாட்',
  'Veggie Bites & Fries': 'வெஜ் ஸ்நாக்ஸ் & ஃப்ரைஸ்',
  'Non-Veg Bites & Burgers': 'நான்-வெஜ் பர்கர் & ஸ்நாக்ஸ்',
  Pizza: 'பீட்சா',
  'Sandwiches - Veg & Toast': 'வெஜ் சாண்ட்விச் & டோஸ்ட்',
  'Non-Veg Sandwiches': 'நான்-வெஜ் சாண்ட்விச்',
  'Bread Omelette & Maggi': 'பிரெட் ஆம்லெட் & மேகி',
  'Momos & Wraps': 'மோமோஸ் & ரேப்ஸ்',
  'Thick Shakes': 'திக் ஷேக்ஸ்',
  'Flavoured Milks': 'சுவை பால்',
  Mojitos: 'மொஜிடோ',
  'Fresh Juices': 'ஃபிரெஷ் ஜூஸ்',
  Soups: 'சூப் வகைகள்',
};

export const NOTE_CHIP_TA: Record<string, string> = {
  'No Sugar': 'சர்க்கரை இல்லை',
  'Low Sugar': 'சர்க்கரை குறைவு',
  'Extra Sugar': 'அதிக சர்க்கரை',
  Strong: 'ஸ்ட்ராங்',
  'Less Milk': 'பால் குறைவு',
  'Ginger Extra': 'இஞ்சி அதிகம்',
  'Extra Hot': 'அதிக சூடு',
  'With Ice': 'ஐஸ் உடன்',
  'Low Ice': 'ஐஸ் குறைவு',
  'No Ice': 'ஐஸ் இல்லை',
  'Less Thick': 'குறைந்த திக்',
  'Extra Mint': 'புதினா அதிகம்',
  'No Salt': 'உப்பு இல்லை',
  'Less Spicy': 'காரம் குறைவு',
  'Extra Spicy': 'அதிக காரம்',
  'Extra Cheese': 'எக்ஸ்ட்ரா சீஸ்',
  'No Onion': 'வெங்காயம் இல்லை',
  'No Mayo': 'மயோனைஸ் இல்லை',
  'Extra Sev': 'எக்ஸ்ட்ரா சேவ்',
  'Less Sweet Chutney': 'இனிப்பு சட்னி குறைவு',
  'Extra Pepper': 'மிளகு அதிகம்',
  'Less Salt': 'உப்பு குறைவு',
  'No Garlic': 'பூண்டு இல்லை',
  Parcel: 'பார்சல்',
};

// Complete Tamil dictionary covering all 108 seeded menu items
export const MENU_NAME_TA: Record<string, string> = {
  // Veggie Bites & Fries
  'Veg Nuggets': 'வெஜ் நக்கெட்ஸ்',
  'Veg Cheese Balls': 'வெஜ் சீஸ் பால்ஸ்',
  'Veg Pop Corn': 'வெஜ் பாப்கார்ன்',
  'Paneer Rolls': 'பன்னீர் ரோல்ஸ்',
  'Cheese Corn Nuggets': 'சீஸ் கார்ன் நக்கெட்ஸ்',
  'Classic French Fries': 'கிளாசிக் பிரெஞ்சு ஃப்ரைஸ்',
  'Peri Peri Fries': 'பெரி பெரி ஃப்ரைஸ்',
  'Cheese Juicy French Fries': 'சீஸ் ஜூசி பிரெஞ்சு ஃப்ரைஸ்',

  // Non-Veg Bites & Burgers
  'Chicken Nugget': 'சிக்கன் நக்கெட்',
  'Chicken Cheese Balls': 'சிக்கன் சீஸ் பால்ஸ்',
  'Chicken Popcorn': 'சிக்கன் பாப்கார்ன்',
  'Chicken Rolls': 'சிக்கன் ரோல்ஸ்',
  'Veg Burger': 'வெஜ் பர்கர்',
  'Paneer Burger': 'பன்னீர் பர்கர்',
  'Chicken Burger': 'சிக்கன் பர்கர்',
  'Chicken Peri Peri Burger': 'சிக்கன் பெரி பெரி பர்கர்',

  // Pizza
  'Veg Cheese Pizza': 'வெஜ் சீஸ் பீட்சா',
  'Margherita Pizza': 'மார்கெரிட்டா பீட்சா',
  'Corn Cheese Pizza': 'கார்ன் சீஸ் பீட்சா',
  'Paneer Tikka Pizza': 'பன்னீர் டிக்கா பீட்சா',
  'Chicken Tikka Pizza': 'சிக்கன் டிக்கா பீட்சா',

  // Mumbai Spl. Chaat
  'Pani Puri': 'பானி பூரி',
  'Sev Puri': 'சேவ் பூரி',
  'Cheese Puri': 'சீஸ் பூரி',
  'Dahi Puri': 'தஹி பூரி',
  'Bhel Puri': 'பேல் பூரி',
  'Papdi Chaat': 'பாபடி சாட்',
  'Corn Bhel Puri': 'கார்ன் பேல் பூரி',
  'Vada Pav': 'வடா பாவ்',
  'Mumbai Sandwich': 'மும்பை சாண்ட்விச்',

  // Flavoured Milks
  'Rose Milk': 'ரோஸ் மில்க்',
  'Badam Milk': 'பாதாம் பால்',
  'Cold Boost': 'குளிர்ந்த பூஸ்ட்',

  // Thick Shakes
  'Spl. Cold Coffee': 'ஸ்பெஷல் கோல்ட் காபி',
  'Vanilla Shake': 'வெனிலா ஷேக்',
  'Chocolate Shake': 'சாக்லேட் ஷேக்',
  'Oreo Shake': 'ஓரியோ ஷேக்',
  'Strawberry Shake': 'ஸ்ட்ராபெரி ஷேக்',
  'Butterscotch Shake': 'பட்டர்ஸ்காட்ச் ஷேக்',
  'Mango Milk Shake': 'மாம்பழ மில்க் ஷேக்',

  // Mojitos
  'Virgin Mojito': 'விர்ஜின் மொஜிடோ',
  'Strawberry Mojito': 'ஸ்ட்ராபெரி மொஜிடோ',
  'Blueberry Mojito': 'புளூபெரி மொஜிடோ',
  'Blue Sky Mojito': 'புளூ ஸ்கை மொஜிடோ',

  // Fresh Juices
  Apple: 'ஆப்பிள் ஜூஸ்',
  Orange: 'ஆரஞ்சு ஜூஸ்',
  Pomegranate: 'மாதுளை ஜூஸ்',
  Mosambi: 'சாத்துக்குடி ஜூஸ்',
  Pineapple: 'அன்னாசி ஜூஸ்',
  Fig: 'அத்திப்பழ ஜூஸ்',
  Watermelon: 'தர்பூசணி ஜூஸ்',
  Mango: 'மாம்பழ ஜூஸ்',
  'Lemon Juice': 'எலுமிச்சை ஜூஸ்',
  'Lemon Soda': 'லெமன் சோடா',

  // Sandwiches - Veg & Toast
  'Veg Sandwich': 'வெஜ் சாண்ட்விச்',
  'Corn Sandwich': 'கார்ன் சாண்ட்விச்',
  'Paneer Sandwich': 'பன்னீர் சாண்ட்விச்',
  'Paneer Tikka Sandwich': 'பன்னீர் டிக்கா சாண்ட்விச்',
  'Extra Cheese': 'எக்ஸ்ட்ரா சீஸ்',
  'Butter Toast': 'பட்டர் டோஸ்ட்',
  'Chilli Cheese Toast': 'சில்லி சீஸ் டோஸ்ட்',
  'Garlic Cheese Bread': 'கார்லிக் சீஸ் பிரெட்',

  // Non-Veg Sandwiches
  'Egg Sandwich': 'முட்டை சாண்ட்விச்',
  'Chicken Tikka Sandwich': 'சிக்கன் டிக்கா சாண்ட்விச்',
  'Chicken Tikka Cheese': 'சிக்கன் டிக்கா சீஸ்',
  'Fried Chicken Sandwich': 'ஃப்ரைடு சிக்கன் சாண்ட்விச்',
  'Peri Peri Fried Chicken': 'பெரி பெரி ஃப்ரைடு சிக்கன்',

  // Bread Omelette & Maggi
  'Classic Bread Omelette': 'கிளாசிக் பிரெட் ஆம்லெட்',
  'Cheese Bread Omelette': 'சீஸ் பிரெட் ஆம்லெட்',
  'Masala Bread Omelette': 'மசாலா பிரெட் ஆம்லெட்',
  'Classic Maggi': 'கிளாசிக் மேகி',
  'Veg Maggi': 'வெஜ் மேகி',
  'Egg Maggi': 'முட்டை மேகி',

  // Momos & Wraps
  'Classic Veg Mix Momos': 'வெஜ் மிக்ஸ் மோமோஸ்',
  'Paneer Momos': 'பன்னீர் மோமோஸ்',
  'Chicken Momos': 'சிக்கன் மோமோஸ்',
  'Fried Momos Add-on': 'ஃப்ரைடு மோமோஸ் (கூடுதல்)',
  'Classic Veg Wrap': 'கிளாசிக் வெஜ் ரேப்',
  'Paneer Tikka Roll': 'பன்னீர் டிக்கா ரோல்',
  'Chicken Tikka Roll': 'சிக்கன் டிக்கா ரோல்',
  'Chicken Loaded Wrap': 'சிக்கன் லோடட் ரேப்',

  // Tea
  'Spl. Tea': 'ஸ்பெஷல் டீ',
  'Black Tea': 'பிளாக் டீ',
  'Ginger Tea': 'இஞ்சி டீ',
  'Masala Tea': 'மசாலா டீ',
  'Cardamom Tea': 'ஏலக்காய் டீ',
  'Sukku Tea': 'சுக்கு டீ',
  'Fresh Lemon Tea': 'எலுமிச்சை டீ',
  'Green Tea': 'கிரீன் டீ',
  'Hibiscus Rose Tea': 'செம்பருத்தி ரோஸ் டீ',

  // Coffee
  'Pure Filter Coffee': 'சுத்தமான ஃபில்டர் காபி',
  'Black Coffee': 'பிளாக் காபி',
  'Regular Coffee': 'ரெகுலர் காபி',
  'Sukku Coffee': 'சுக்கு காபி',
  'Hazelnut Coffee': 'ஹேசல்நட் காபி',
  'Butterscotch Coffee': 'பட்டர்ஸ்காட்ச் காபி',
  'French Vanilla': 'பிரெஞ்சு வெனிலா காபி',

  // Hot Drinks & Milo
  Milk: 'பால்',
  'Sukku Milk': 'சுக்கு பால்',
  Boost: 'பூஸ்ட்',
  Horlicks: 'ஹார்லிக்ஸ்',
  'Hot Badam Drink': 'சூடான பாதாம் பால்',
  'Hot Milo': 'சூடான மைலோ',
  'Cold Milo': 'குளிர்ந்த மைலோ',

  // Soups
  'Hot & Sour Soup': 'ஹாட் & சோர் சூப்',
  'Mixed Veg Soup': 'மிக்ஸ்டு வெஜ் சூப்',
  'Sweet Corn Veg Soup': 'ஸ்வீட் கார்ன் வெஜ் சூப்',
  'Sweet Corn Chicken Soup': 'ஸ்வீட் கார்ன் சிக்கன் சூப்',
};

export function getMenuName(item: Pick<MenuItem, 'name' | 'nameTa'>, lang: AppLang): string {
  if (lang === 'ta') {
    return item.nameTa?.trim() || MENU_NAME_TA[item.name] || item.name;
  }
  return item.name;
}

export function getSectionName(section: string, lang: AppLang, customTa?: string): string {
  if (lang === 'ta') {
    return customTa?.trim() || SECTION_NAME_TA[section] || section;
  }
  return section;
}

export function getNoteLabel(note: string, lang: AppLang): string {
  if (lang === 'ta') {
    return NOTE_CHIP_TA[note] ?? note;
  }
  return note;
}

export function getDietaryLabel(type: 'all' | DietaryType, lang: AppLang): string {
  if (lang === 'ta') {
    switch (type) {
      case 'all':
        return 'அனைத்தும்';
      case 'veg':
        return 'சைவம்';
      case 'egg':
        return 'முட்டை';
      case 'non-veg':
        return 'அசைவம்';
    }
  }
  return type === 'all' ? 'All' : type;
}

export function getStatusLabel(status: OrderStatus, lang: AppLang): string {
  if (lang === 'ta') {
    switch (status) {
      case 'pending':
        return 'வரிசையில்';
      case 'preparing':
        return 'தயாராகிறது';
      case 'ready':
        return 'ரெடி! பெற்றுக்கொள்ளுங்கள்';
      case 'completed':
        return 'வழங்கப்பட்டது';
      case 'cancelled':
        return 'ரத்து செய்யப்பட்டது';
    }
  }
  return status.toUpperCase();
}

export function normalizeWhatsappDigits(phone?: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith('0') && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsappBillUrl(
  order: Order,
  settings: { shopName: string; address: string; whatsappNumber: string },
  origin: string
): string {
  const customerDigits = normalizeWhatsappDigits(order.customerPhone);
  const shopWaDigits = normalizeWhatsappDigits(settings.whatsappNumber) || '919958824308';
  const trackUrl = origin ? `${origin}/track/${encodeURIComponent(order.id)}` : `/track/${order.id}`;

  const itemLines = order.items.map((item) => {
    const notes = [
      ...(item.notes ?? []),
      ...(item.customNote ? [item.customNote] : []),
    ].join(', ');
    return `- ${item.qty}x ${item.name}${notes ? ` (${notes})` : ''} : ₹${item.price * item.qty}`;
  });

  const discountTotal =
    (order.discount ?? 0) + (order.promoDiscount ?? 0) + (order.loyaltyDiscount ?? 0);

  const lines = [
    `*${settings.shopName}*`,
    settings.address,
    `--------------------------------`,
    `Token: *#${order.tokenNumber}* | Order: *${order.id}*`,
    `Type: ${order.orderType.toUpperCase()}${order.tableLabel ? ` (${order.tableLabel})` : ''}`,
    `Customer: ${order.customerName}`,
    ``,
    `*Items:*`,
    ...itemLines,
    ``,
    ...(order.parcelCharge && order.parcelCharge > 0
      ? [`Parcel Charge: ₹${order.parcelCharge}`]
      : []),
    ...(discountTotal > 0 ? [`Savings / Discount: -₹${discountTotal}`] : []),
    `*Total: ₹${order.total}* (${order.paymentStatus.toUpperCase()})`,
    ``,
    `Track Live Order Status:`,
    trackUrl,
    ``,
    `Shop WhatsApp: +${shopWaDigits}`,
    `Thank you! Visit again!`,
  ];

  const encoded = encodeURIComponent(lines.join('\n'));
  return customerDigits
    ? `https://wa.me/${customerDigits}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function isSectionOpenNow(schedule?: SectionWindow, now = new Date()): boolean {
  if (!schedule || (!schedule.availableFrom && !schedule.availableTo)) return true;
  const istStr = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const hhmm = istStr.slice(0, 5);
  const from = schedule.availableFrom?.trim();
  const to = schedule.availableTo?.trim();
  if (from && to) {
    if (from <= to) return hhmm >= from && hhmm <= to;
    return hhmm >= from || hhmm <= to;
  }
  if (from) return hhmm >= from;
  if (to) return hhmm <= to;
  return true;
}
