import { GiftCatalogItem } from '../types/app';

const ALL_GIFTS: GiftCatalogItem[] = [
  { giftId: 'balloon_gift_box', name: 'Balloon gift box', currency: 'COIN', price: 500, accentHex: '#D76E85', imageUrl: '/gifts/balloon_gift_box.png', effect: 'confetti' },
  { giftId: 'bear_love', name: 'Bear love', currency: 'COIN', price: 550, accentHex: '#D76240', imageUrl: '/gifts/bear_love.png', effect: 'hearts' },
  { giftId: 'confetti', name: 'Confetti', currency: 'COIN', price: 600, accentHex: '#ACBAA2', imageUrl: '/gifts/confetti.png', effect: 'confetti' },
  { giftId: 'hanging_lights', name: 'Hanging Lights', currency: 'COIN', price: 750, accentHex: '#D0B253', imageUrl: '/gifts/hanging_lights.png', effect: 'stars' },
  { giftId: 'hearts', name: 'Hearts', currency: 'COIN', price: 800, accentHex: '#F85997', imageUrl: '/gifts/hearts.png', effect: 'hearts' },
  { giftId: 'lock_and_key', name: 'Lock and Key', currency: 'COIN', price: 850, accentHex: '#5E94CA', imageUrl: '/gifts/lock_and_key.png', effect: 'hearts' },
  { giftId: 'love_you', name: 'Love You', currency: 'COIN', price: 900, accentHex: '#D490B1', imageUrl: '/gifts/love_you.png', effect: 'hearts' },
  { giftId: 'naughty_chicken', name: 'Naughty Chicken', currency: 'COIN', price: 1200, accentHex: '#EFC15D', imageUrl: '/gifts/naughty_chicken.png', effect: 'burst' },
  { giftId: 'boiling_cauldron', name: 'Boiling cauldron', currency: 'COIN', price: 1500, accentHex: '#7EA285', imageUrl: '/gifts/boiling_cauldron.png', effect: 'burst' },
  { giftId: 'good_night', name: 'Good Night', currency: 'COIN', price: 1600, accentHex: '#57A0D2', imageUrl: '/gifts/good_night.png', effect: 'stars' },
  { giftId: 'pumpkin_head', name: 'Pumpkin head', currency: 'COIN', price: 1700, accentHex: '#F3BF2F', imageUrl: '/gifts/pumpkin_head.png', effect: 'burst' },
  { giftId: 'relaxed_goose', name: 'Relaxed Goose', currency: 'COIN', price: 1800, accentHex: '#F68B26', imageUrl: '/gifts/relaxed_goose.png', effect: 'burst' },
  { giftId: 'singing_mic', name: 'Singing mic', currency: 'COIN', price: 1900, accentHex: '#D6A075', imageUrl: '/gifts/singing_mic.png', effect: 'notes' },
  { giftId: 'tom_s_hug', name: "Tom's Hug", currency: 'COIN', price: 2000, accentHex: '#A87955', imageUrl: '/gifts/tom_s_hug.png', effect: 'hearts' },
  { giftId: 'beating_heart', name: 'Beating Heart', currency: 'COIN', price: 2500, accentHex: '#F57E1C', imageUrl: '/gifts/beating_heart.png', effect: 'hearts' },
  { giftId: 'dj_glasses', name: 'DJ Glasses', currency: 'COIN', price: 50000, accentHex: '#37A3C1', imageUrl: '/gifts/dj_glasses.png', effect: 'notes' },
  { giftId: 'lion_s_mane', name: "Lion's Mane", currency: 'COIN', price: 55000, accentHex: '#D39558', imageUrl: '/gifts/lion_s_mane.png', effect: 'burst' },
  { giftId: 'money_gun', name: 'Money Gun', currency: 'COIN', price: 60000, accentHex: '#E76DA0', imageUrl: '/gifts/money_gun.png', effect: 'confetti' },
  { giftId: 'you_re_amazing', name: "You're Amazing", currency: 'COIN', price: 65000, accentHex: '#D97D43', imageUrl: '/gifts/you_re_amazing.png', effect: 'burst' },
  { giftId: 'happy_weekend', name: 'Happy Weekend', currency: 'COIN', price: 72000, accentHex: '#CFAA31', imageUrl: '/gifts/happy_weekend.png', effect: 'burst' },
  { giftId: 'lovely_music', name: 'Lovely Music', currency: 'COIN', price: 85000, accentHex: '#05E6EE', imageUrl: '/gifts/lovely_music.png', effect: 'notes' },
  { giftId: 'travel_with_you', name: 'Travel with You', currency: 'COIN', price: 95000, accentHex: '#D8943A', imageUrl: '/gifts/travel_with_you.png', effect: 'burst' },
  { giftId: 'blooming_ribbons', name: 'Blooming Ribbons', currency: 'COIN', price: 105000, accentHex: '#B08D39', imageUrl: '/gifts/blooming_ribbons.png', effect: 'petals' },
  { giftId: 'gerry_the_giraffe', name: 'Gerry the Giraffe', currency: 'COIN', price: 115000, accentHex: '#CAA174', imageUrl: '/gifts/gerry_the_giraffe.png', effect: 'burst' },
  { giftId: 'glowing_jellyfish', name: 'Glowing Jellyfish', currency: 'COIN', price: 125000, accentHex: '#BBB18F', imageUrl: '/gifts/glowing_jellyfish.png', effect: 'glow' },
  { giftId: 'diamond_tree', name: 'Diamond Tree', currency: 'COIN', price: 138000, accentHex: '#8F77D4', imageUrl: '/gifts/diamond_tree.png', effect: 'diamonds' },
  { giftId: 'fireworks', name: 'Fireworks', currency: 'COIN', price: 150000, accentHex: '#6EA0C7', imageUrl: '/gifts/fireworks.png', effect: 'fireworks' },
  { giftId: 'fountain', name: 'Fountain', currency: 'COIN', price: 165000, accentHex: '#B48C6E', imageUrl: '/gifts/fountain.png', effect: 'glow' },
  { giftId: 'moonlight_flower', name: 'Moonlight flower', currency: 'COIN', price: 180000, accentHex: '#8065D8', imageUrl: '/gifts/moonlight_flower.png', effect: 'petals' },
  { giftId: 'card_to_you', name: 'Card to You', currency: 'COIN', price: 195000, accentHex: '#B7333D', imageUrl: '/gifts/card_to_you.png', effect: 'hearts' },
  { giftId: 'chasing_the_dream', name: 'Chasing the dream', currency: 'COIN', price: 210000, accentHex: '#7887A9', imageUrl: '/gifts/chasing_the_dream.png', effect: 'burst' },
  { giftId: 'cyber_heart', name: 'Cyber Heart', currency: 'COIN', price: 225000, accentHex: '#F11090', imageUrl: '/gifts/cyber_heart.png', effect: 'hearts' },
  { giftId: 'lover_s_lock', name: "Lover's Lock", currency: 'COIN', price: 240000, accentHex: '#9E645A', imageUrl: '/gifts/lover_s_lock.png', effect: 'hearts' },
  { giftId: 'love_drop', name: 'Love Drop', currency: 'COIN', price: 258000, accentHex: '#DA6187', imageUrl: '/gifts/love_drop.png', effect: 'hearts' },
  { giftId: 'mystery_firework', name: 'Mystery Firework', currency: 'COIN', price: 275000, accentHex: '#E25B92', imageUrl: '/gifts/mystery_firework.png', effect: 'fireworks' },
  { giftId: 'royal_crown', name: 'Royal Crown', currency: 'COIN', price: 295000, accentHex: '#D27932', imageUrl: '/gifts/royal_crown.png', effect: 'stars' },
  { giftId: 'neon_drift', name: 'Neon Drift', currency: 'COIN', price: 300000, accentHex: '#2680F3', imageUrl: '/gifts/neon_drift.png', effect: 'streaks' },
  { giftId: 'diamond_ring', name: 'Diamond Ring', currency: 'COIN', price: 350000, accentHex: '#9CBACC', imageUrl: '/gifts/diamond_ring.png', effect: 'diamonds' },
  { giftId: 'phoenix_rise', name: 'Phoenix Rise', currency: 'COIN', price: 450000, accentHex: '#FC6F01', imageUrl: '/gifts/phoenix_rise.png', effect: 'embers' },
  { giftId: 'galaxy_castle', name: 'Galaxy Castle', currency: 'COIN', price: 520000, accentHex: '#4567F0', imageUrl: '/gifts/galaxy_castle.png', effect: 'aurora' },
  { giftId: 'golden_lion', name: 'Golden Lion', currency: 'COIN', price: 700000, accentHex: '#F99A05', imageUrl: '/gifts/golden_lion.png', effect: 'stars' },
  { giftId: 'luxury_yacht', name: 'Luxury Yacht', currency: 'COIN', price: 780000, accentHex: '#13C5C2', imageUrl: '/gifts/luxury_yacht.png', effect: 'glow' },
  { giftId: 'private_jet', name: 'Private Jet', currency: 'COIN', price: 890000, accentHex: '#D5902D', imageUrl: '/gifts/private_jet.png', effect: 'streaks' },
  { giftId: 'aurora_dragon', name: 'Aurora Dragon', currency: 'COIN', price: 1000000, accentHex: '#30B7E9', imageUrl: '/gifts/aurora_dragon.png', effect: 'aurora' },
];

// Full picker catalog: every tier (classic / premium / luxury) is included so
// the Premium and Luxury tabs are never empty. Affordability is enforced by the
// per-item balance checks in the pickers and the wallet transaction itself.
export const GIFT_CATALOG: GiftCatalogItem[] = ALL_GIFTS;

// Every gift id (including retired expensive ones) stays resolvable so
// historical gift events and counters never break.
export const GIFT_BY_ID = new Map(ALL_GIFTS.map((g) => [g.giftId, g]));

export type GiftTier = 'classic' | 'premium' | 'luxury';

export function giftTier(price: number): GiftTier {
  if (price >= 300000) return 'luxury';
  if (price >= 50000) return 'premium';
  return 'classic';
}