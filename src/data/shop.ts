export const STORES = ['ALDI', 'Coles', 'Woolworths', 'Other'] as const;
/** Common places to buy groceries in India, offered when the list is in rupees. */
export const STORES_IN = ['Local kirana', 'DMart', 'BigBasket', 'Blinkit', 'Zepto', 'Swiggy Instamart', 'Reliance Smart', 'Other'] as const;
export const storesFor = (c: 'INR' | 'AUD'): readonly string[] => (c === 'INR' ? STORES_IN : STORES);

/**
 * pack: shelf price of one pack (null when the line mixes several products).
 * use: packs used per week (weekly cost = pack * use). For mixed lines, weekly is stored directly.
 */
export interface ShopItem {
  id: string;
  name: string;
  qty: string;
  store: string;
  product: string;
  pack: number | null;
  use: number;
  weekly?: number;
  unit?: string;
  checked?: string;
}

export const weeklyCost = (i: ShopItem) => (i.pack != null ? i.pack * i.use : i.weekly ?? 0);

const r = (weekly: number, pack: number) => Math.round((weekly / pack) * 1000) / 1000;

/** Starter list for the high-protein Adelaide budget plan. Prices checked 24 Nov 2026. */
export const SHOP_TEMPLATE: ShopItem[] = [
  { id: 'chicken', name: 'Chicken breast fillets', qty: '1.05 kg', store: 'ALDI', product: 'Broad Oak bulk pack', pack: 10.99, use: 1.05, unit: '/kg' },
  { id: 'basa', name: 'Frozen basa fillets', qty: '200 g', store: 'ALDI', product: 'Ocean Royale basa 1 kg', pack: 7.29, use: r(1.46, 7.29) },
  { id: 'beef', name: 'Extra lean beef mince', qty: '160 g', store: 'ALDI', product: 'Jindurra extra lean 500 g', pack: 8.99, use: r(2.88, 8.99) },
  { id: 'turkey', name: 'Turkey mince', qty: '175 g', store: 'ALDI', product: 'Broad Oak turkey mince 500 g', pack: 6.0, use: r(2.1, 6) },
  { id: 'tofu', name: 'Firm tofu', qty: '330 g', store: 'ALDI', product: 'Earth Grown firm tofu 450 g', pack: 2.59, use: r(1.9, 2.59) },
  { id: 'tuna', name: 'Tuna in springwater', qty: '3/4 can', store: 'ALDI', product: 'Portview tuna 425 g', pack: 3.29, use: 0.75 },
  { id: 'eggs', name: 'Free range eggs', qty: '8 eggs', store: 'ALDI', product: 'Lodge Farms 12 pack', pack: 6.19, use: r(4.13, 6.19) },
  { id: 'cottage', name: 'Low fat cottage cheese', qty: '550 g', store: 'ALDI', product: 'Westacre cottage cheese 500 g', pack: 6.49, use: 1.1 },
  { id: 'milkwhey', name: 'Light milk and whey', qty: '1 L milk, 150 g whey', store: 'ALDI', product: 'Milk 2 L and Onset whey 500 g', pack: 27.38, use: r(8.9, 27.38) },
  { id: 'carbs', name: 'Oats, rice, flour, wraps, bread', qty: 'Weekly portions', store: 'ALDI', product: 'ALDI staples, wraps from Coles', pack: null, use: 1, weekly: 4.99 },
  { id: 'chickpeas', name: 'Chickpeas', qty: '1 can', store: 'ALDI', product: 'Chickpeas 400 g can', pack: 0.89, use: 1 },
  { id: 'veg', name: 'Frozen mixed vegetables', qty: '2 kg', store: 'ALDI', product: 'Market Fare mixed veg 1 kg', pack: 2.79, use: 2, unit: '/bag' },
  { id: 'salad', name: 'Carrots and baby cos', qty: 'About 1.2 kg', store: 'ALDI', product: 'Carrots 1 kg and baby cos 2 pack', pack: 5.08, use: 1 },
  { id: 'fruit', name: 'Berries, bananas, apples, orange', qty: '600 g, 700 g, 550 g, 1', store: 'ALDI', product: 'Frozen berries 500 g and fresh fruit', pack: null, use: 1, weekly: 15.22 },
  { id: 'pantry', name: 'Almonds, oil, chia, peanut butter', qty: '110 g, 65 ml, 35 g, 10 g', store: 'ALDI', product: 'Forresters almonds 750 g and pantry', pack: null, use: 1, weekly: 3.65 },
  { id: 'salmon', name: 'Canned pink salmon', qty: '1 can', store: 'Coles', product: 'Coles pink salmon 415 g', pack: 6.5, use: 1 },
  { id: 'yoghurt', name: '0% high protein Greek yoghurt', qty: '1.2 kg', store: 'Coles', product: 'Coles Perform high protein 900 g', pack: 7.0, use: r(9.33, 7) },
  { id: 'lentils', name: 'Dried red lentils', qty: '350 g', store: 'Coles', product: 'Coles red split lentils 1 kg', pack: 4.0, use: 0.35 },
  { id: 'potatoes', name: 'Washed potatoes', qty: '560 g', store: 'Woolworths', product: 'Woolworths washed potatoes 2 kg', pack: 4.0, use: 0.28 },
];

export const TRIM: [string, number, string][] = [
  ['Cottage cheese to chicken or tuna', 4.0, 'Swap 550 g cottage cheese for 280 g chicken breast or one can of tuna.'],
  ['Frozen berries to bananas and apples', 4.8, 'Swap 600 g berries for extra bananas and seasonal apples.'],
  ['Beef, turkey and salmon to basa and mackerel', 5.0, 'Use extra frozen basa and one can of mackerel for omega-3s.'],
];

export const PPD: [string, string, string, string, string][] = [
  ['Dried red split lentils', '60.0', '$0.50', '27%', 'Cheapest protein and fibre; batch-cooks in 15 minutes'],
  ['Frozen basa fillets', '23.3', '$1.29', '76%', 'Best lean animal protein per dollar; cooks from frozen'],
  ['Tuna in springwater 425 g', '22.8', '$1.32', '91%', 'Zero prep, near pure protein'],
  ['Firm tofu 450 g', '20.8', '$1.44', '37%', 'Complete plant protein plus calcium'],
  ['Chicken breast bulk', '20.5', '$1.47', '78%', 'The everyday anchor'],
  ['Whey protein 500 g', '15.0', '$2.00', '75%', 'Quick protein for breakfasts and smoothies'],
  ['0% high protein Greek yoghurt', '12.9', '$2.33', '68%', 'Best yoghurt for protein per dollar'],
  ['Canned pink salmon 415 g', '11.1', '$2.71', '67%', 'Omega-3 and calcium for far less than fresh'],
];
