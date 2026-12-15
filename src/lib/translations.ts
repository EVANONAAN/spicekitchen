import type { AppLang, MenuItem, Order, OrderStatus, SectionWindow } from './types';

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

export const MENU_NAME_TA: Record<string, string> = {
  'Spl. Tea': 'ஸ்பெஷல் டீ',
  'Black Tea': 'பிளாக் டீ',
  'Ginger Tea': 'இஞ்சி டீ',
  'Masala Tea': 'மசாலா டீ',
  'Cardamom Tea': 'ஏலக்காய் டீ',
  'Sukku Tea': 'சுக்கு டீ',
  'Fresh Lemon Tea': 'எலுமிச்சை டீ',
  'Green Tea': 'கிரீன் டீ',
  'Hibiscus Rose Tea': 'செம்பருத்தி ரோஸ் டீ',
  'Pure Filter Coffee': 'சுத்தமான ஃபில்டர் காபி',
  'Black Coffee': 'பிளாக் காபி',
  'Regular Coffee': 'ரெகுலர் காபி',
  'Sukku Coffee': 'சுக்கு காபி',
  'Hazelnut Coffee': 'ஹேசல்நட் காபி',
  'Butterscotch Coffee': 'பட்டர்ஸ்காட்ச் காபி',
  'French Vanilla': 'பிரெஞ்சு வெனிலா காபி',
  Milk: 'பால்',
  'Sukku Milk': 'சுக்கு பால்',
  Boost: 'பூஸ்ட்',
  Horlicks: 'ஹார்லிக்ஸ்',
  'Hot Badam Drink': 'சூடான பாதாம் பால்',
  'Hot Milo': 'சூடான மைலோ',
  'Cold Milo': 'குளிர்ந்த மைலோ',
  'Vada Pav': 'வடா பாவ்',
  'Cheese Vada Pav': 'சீஸ் வடா பாவ்',
  'Pani Puri': 'பானி பூரி',
  'Bhel Puri': 'பேல் பூரி',
  'Dahi Puri': 'தஹி பூரி',
  'Sev Puri': 'சேவ் பூரி',
  'Samosa Chaat': 'சமோசா சாட்',
  'Samosa (2 pcs)': 'சமோசா (2 பீஸ்)',
  'French Fries': 'பிரெஞ்சு ஃப்ரைஸ்',
  'Peri Peri Fries': 'பெரி பெரி ஃப்ரைஸ்',
  'Classic Bread Omelette': 'கிளாசிக் பிரெட் ஆம்லெட்',
  'Cheese Bread Omelette': 'சீஸ் பிரெட் ஆம்லெட்',
  'Classic Maggi': 'கிளாசிக் மேகி',
  'Cheese Maggi': 'சீஸ் மேகி',
  'Veg Momos (6 pcs)': 'வெஜ் மோமோஸ் (6 பீஸ்)',
  'Chicken Momos (6 pcs)': 'சிக்கன் மோமோஸ் (6 பீஸ்)',
  'Badam Milk': 'பாதாம் பால்',
  'Rose Milk': 'ரோஸ் மில்க்',
  'Cold Coffee': 'கோல்ட் காபி',
  'Sweet Lassi': 'இனிப்பு லஸ்ஸி',
  'Fresh Lime': 'ஃபிரெஷ் லைம் ஜூஸ்',
  'Watermelon Juice': 'தர்பூசணி ஜூஸ்',
  'Pineapple Juice': 'அன்னாசி ஜூஸ்',
  'Mint Mojito': 'மின்ட் மொஜிடோ',
  'Blue Curacao Mojito': 'புளூ குராசோ மொஜிடோ',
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
