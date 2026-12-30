export const RARITY_TIERS = {
  common: {
    id: "common",
    label: "COMMON",
    color: "#5f8d78",
    bg: "#e3f2ea",
    weight: 52,
    zoneWidth: 0.30,
    perfectWidth: 0.09,
    markerSpeed: 0.85
  },
  uncommon: {
    id: "uncommon",
    label: "UNCOMMON",
    color: "#3a7ca5",
    bg: "#dfeff9",
    weight: 30,
    zoneWidth: 0.23,
    perfectWidth: 0.075,
    markerSpeed: 1.08
  },
  rare: {
    id: "rare",
    label: "RARE",
    color: "#8c52a8",
    bg: "#f1e4f8",
    weight: 13,
    zoneWidth: 0.18,
    perfectWidth: 0.06,
    markerSpeed: 1.32
  },
  legendary: {
    id: "legendary",
    label: "LEGENDARY",
    color: "#c9831d",
    bg: "#fff2d6",
    weight: 5,
    zoneWidth: 0.14,
    perfectWidth: 0.05,
    markerSpeed: 1.56
  }
};

export const FISH_CATALOG = [
  {
    id: "sunny_minnow",
    name: "Sunny Minnow",
    category: "fish",
    icon: "🐟",
    accent: "#6ec3d4",
    rarity: "common",
    minCm: 8.0,
    maxCm: 15.5,
    description: "A cheerful silver-blue swimmer that loves warm pier shadows."
  },
  {
    id: "sand_goby",
    name: "Sand Goby",
    category: "fish",
    icon: "🐠",
    accent: "#d9b37c",
    rarity: "common",
    minCm: 10.5,
    maxCm: 19.0,
    description: "Rests near sandy shallows watching fluffy clouds drift across the sky."
  },
  {
    id: "breeze_sardine",
    name: "Breeze Sardine",
    category: "fish",
    icon: "🐟",
    accent: "#7ba7c7",
    rarity: "common",
    minCm: 12.0,
    maxCm: 22.5,
    description: "Travels in shimmering little schools all around Little Island."
  },
  {
    id: "coral_perch",
    name: "Coral Perch",
    category: "fish",
    icon: "🐠",
    accent: "#f08a6c",
    rarity: "uncommon",
    minCm: 20.0,
    maxCm: 36.5,
    description: "Striped in warm sunset coral hues; a favorite catch among islanders."
  },
  {
    id: "bell_puffer",
    name: "Bell Puffer",
    category: "fish",
    icon: "🐡",
    accent: "#e8be5d",
    rarity: "uncommon",
    minCm: 16.0,
    maxCm: 28.5,
    description: "Puffs up like a round floating lantern whenever startled."
  },
  {
    id: "moonfin_snapper",
    name: "Moonfin Snapper",
    category: "fish",
    icon: "🎏",
    accent: "#b58be6",
    rarity: "rare",
    minCm: 34.0,
    maxCm: 58.0,
    description: "Its translucent fins shimmer pale violet-gold in afternoon light."
  },
  {
    id: "lagoon_ray",
    name: "Lagoon Glider Ray",
    category: "fish",
    icon: "🌊",
    accent: "#4a90b8",
    rarity: "rare",
    minCm: 45.0,
    maxCm: 76.0,
    description: "Glides effortlessly beneath wooden piers like a gentle sea kite."
  },
  {
    id: "crown_sunfish",
    name: "Crown Sunfish",
    category: "fish",
    icon: "✨",
    accent: "#f4b63f",
    rarity: "legendary",
    minCm: 68.0,
    maxCm: 118.0,
    description: "A legendary golden giant said to bring clear skies to Little Island."
  }
];

export const FORAGE_CATALOG = [
  {
    id: "sunpetal_flower",
    name: "Sunpetal Blossom",
    category: "forage",
    icon: "🌼",
    accent: "#f3d77c",
    rarity: "common",
    description: "Fragrant golden-pink petals gathered from the sunny island garden."
  },
  {
    id: "coral_seashell",
    name: "Pearlescent Seashell",
    category: "forage",
    icon: "🐚",
    accent: "#f2b7b0",
    rarity: "uncommon",
    description: "A smooth pastel shell washed onto the sandy shore by gentle waves."
  },
  {
    id: "breeze_lavender",
    name: "Sea-Breeze Lavender",
    category: "forage",
    icon: "🌿",
    accent: "#c5aee8",
    rarity: "uncommon",
    description: "Calming coastal herbs growing along the breezy eastern hillside."
  },
  {
    id: "pine_mushroom",
    name: "Cozy Pine Mushroom",
    category: "forage",
    icon: "🍄",
    accent: "#d9826c",
    rarity: "rare",
    description: "Plump earthy mushrooms tucked beneath shady western pine roots."
  }
];

export const CROP_CATALOG = [
  {
    id: "strawberry",
    name: "Garden Strawberry",
    category: "crop",
    icon: "🍓",
    accent: "#e8667a",
    rarity: "common",
    description: "A sweet sun-ripened strawberry picked from the little garden bed."
  },
  {
    id: "garden_herb",
    name: "Cozy Garden Herb",
    category: "crop",
    icon: "🌿",
    accent: "#6fae72",
    rarity: "common",
    description: "Fragrant fresh herb grown in your own sunny plot."
  },
  {
    id: "sunflower",
    name: "Little Sunflower",
    category: "crop",
    icon: "🌻",
    accent: "#f3c64c",
    rarity: "uncommon",
    description: "A bright golden bloom that follows the island sun all day long."
  }
];

export const ALL_ITEMS = [...FISH_CATALOG, ...FORAGE_CATALOG, ...CROP_CATALOG];
export const ITEMS_BY_ID = Object.fromEntries(ALL_ITEMS.map((item) => [item.id, item]));
export const FISH_BY_ID = Object.fromEntries(FISH_CATALOG.map((f) => [f.id, f]));
export const CROPS_BY_ID = Object.fromEntries(CROP_CATALOG.map((c) => [c.id, c]));

export function rollRandomFish(rng = Math.random) {
  const tiers = Object.values(RARITY_TIERS);
  const totalWeight = tiers.reduce((acc, t) => acc + t.weight, 0);
  let ticket = rng() * totalWeight;
  let chosenRarity = "common";
  for (const tier of tiers) {
    ticket -= tier.weight;
    if (ticket <= 0) {
      chosenRarity = tier.id;
      break;
    }
  }
  const pool = FISH_CATALOG.filter((f) => f.rarity === chosenRarity);
  return pool[Math.floor(rng() * pool.length)] || FISH_CATALOG[0];
}

export function rollFishLengthCm(species, isPerfect = false, rng = Math.random) {
  const baseRoll = isPerfect ? 0.65 + rng() * 0.35 : rng() * 0.92;
  const cm = species.minCm + (species.maxCm - species.minCm) * baseRoll;
  return Math.round(cm * 10) / 10;
}
