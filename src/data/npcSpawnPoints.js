import {
  BRIDGE_Z,
  DOCK_MAX_X,
  DOCK_Z,
  riverCenterX,
  riverHalfWidth,
  terrainHeight,
} from '../utils/worldMath.js';

export function bankPos(z, side, bankOffset) {
  const x = riverCenterX(z) + side * (riverHalfWidth(z) + bankOffset);
  const y = terrainHeight(x, z);
  return { x, y, z };
}

// Shared Item Catalog for Merchants & Hunter Loot
export const MERCHANT_CATALOG = [
  // Arrows
  {
    id: 'arrows_bundle',
    name: 'Wooden Arrows (x10)',
    category: 'Arrows',
    price: 20,
    sellPrice: 10,
    desc: 'Restock +10 bow arrows for hunting & combat.',
    effect: { arrows: 10 },
    icon: '🏹',
  },
  {
    id: 'steel_arrows',
    name: 'Bodkin Arrows (x15)',
    category: 'Arrows',
    price: 40,
    sellPrice: 20,
    desc: '+15 precision arrows & +1 bow power charge.',
    effect: { arrows: 15, arrowBonusDmg: 1 },
    icon: '➶',
  },
  // Food
  {
    id: 'bread_loaf',
    name: 'Hearth Bread',
    category: 'Food',
    price: 15,
    sellPrice: 7,
    desc: 'Fresh baked loaf. Restores 20 HP.',
    effect: { heal: 20 },
    icon: '🍞',
  },
  {
    id: 'roast_venison',
    name: 'Roast Venison',
    category: 'Food',
    price: 30,
    sellPrice: 15,
    desc: 'Hearty hunter meal. Restores 45 HP.',
    effect: { heal: 45 },
    icon: '🍖',
  },
  // Potions
  {
    id: 'health_potion',
    name: 'Crimson Elixir',
    category: 'Potions',
    price: 45,
    sellPrice: 22,
    desc: 'Alchemical vial. Restores 75 HP instantly.',
    effect: { heal: 75 },
    icon: '🧪',
  },
  {
    id: 'wind_tonic',
    name: 'Gale Tonic',
    category: 'Potions',
    price: 50,
    sellPrice: 25,
    desc: 'Restores +40 HP & refills Ship Wind Surge.',
    effect: { heal: 40, wind: 1.0 },
    icon: '💧',
  },
  // Treasure Items (sellable loot or collector items)
  {
    id: 'emerald_idol',
    name: 'Emerald Idol',
    category: 'Treasure',
    price: 85,
    sellPrice: 55,
    desc: 'Ancient river relic prized by collectors.',
    effect: { treasure: true },
    icon: '💎',
  },
  {
    id: 'dragon_scale',
    name: 'Dragon Scale',
    category: 'Treasure',
    price: 110,
    sellPrice: 75,
    desc: 'Irradiant drake scale. High trade value.',
    effect: { treasure: true },
    icon: '🐉',
  },
  {
    id: 'hunter_medallion',
    name: 'Hunter Insignia',
    category: 'Treasure',
    price: 60,
    sellPrice: 40,
    desc: 'Bronze badge carried by forest outlaws.',
    effect: { treasure: true },
    icon: '🪙',
  },
  // Equipment
  {
    id: 'equip_longbow',
    name: 'Recurve Warbow',
    category: 'Equipment',
    price: 120,
    sellPrice: 60,
    desc: 'Permanent upgrade: +1 Arrow Damage & faster draw.',
    effect: { equipSlot: 'bow', bonusDmg: 1 },
    icon: '🎯',
  },
  {
    id: 'equip_armor',
    name: 'Ranger Leather Brigandine',
    category: 'Equipment',
    price: 135,
    sellPrice: 68,
    desc: 'Permanent upgrade: +30 Max Health.',
    effect: { equipSlot: 'armor', bonusMaxHp: 30 },
    icon: '🛡️',
  },
  {
    id: 'equip_boots',
    name: 'Windstrider Boots',
    category: 'Equipment',
    price: 100,
    sellPrice: 50,
    desc: 'Permanent upgrade: +18% on-foot sprint speed.',
    effect: { equipSlot: 'boots', bonusSpeed: 0.18 },
    icon: '🥾',
  },
];

export const ITEM_BY_ID = Object.fromEntries(MERCHANT_CATALOG.map((item) => [item.id, item]));

export const LOOT_TABLE = [
  { id: 'hunter_medallion', chance: 0.45, label: 'Hunter Insignia' },
  { id: 'bread_loaf', chance: 0.3, label: 'Hearth Bread' },
  { id: 'health_potion', chance: 0.25, label: 'Crimson Elixir' },
  { id: 'emerald_idol', chance: 0.16, label: 'Emerald Idol' },
];

// Static settlement props (buildings, stalls, gates, campfires, tents)
export const SETTLEMENT_STRUCTURES = [
  // --- Riverhaven Dock & Village (z ~ -22..+18, Right Bank) ---
  { id: 'rh_hut_1', type: 'house', ...bankPos(13.5, 1, 15.0), yaw: -1.4, snow: false },
  { id: 'rh_hut_2', type: 'house', ...bankPos(-2.0, 1, 16.5), yaw: -1.55, snow: false },
  { id: 'rh_hut_3', type: 'house', ...bankPos(-20.5, 1, 14.5), yaw: -1.3, snow: false },
  { id: 'rh_stall_1', type: 'stall', ...bankPos(9.2, 1, 7.2), yaw: -1.6, color: 0xeab308, snow: false },
  { id: 'rh_stall_2', type: 'stall', ...bankPos(-15.5, 1, 7.6), yaw: -1.5, color: 0x0ea5e9, snow: false },
  { id: 'rh_gate_1', type: 'gate', ...bankPos(17.5, 1, 9.0), yaw: 0.1, snow: false },
  { id: 'rh_fire_1', type: 'campfire', ...bankPos(-11.5, 1, 12.0), yaw: 0, snow: false },
  { id: 'rh_bench_1', type: 'bench', ...bankPos(-11.5, 1, 10.2), yaw: 0, snow: false },
  { id: 'rh_bench_2', type: 'bench', ...bankPos(4.5, 1, 11.2), yaw: 1.5, snow: false },

  // --- Sunspire Roadside Inn / Forest Hut (z ~ -56) ---
  { id: 'sun_hut_1', type: 'house', ...bankPos(-56.0, 1, 13.0), yaw: -1.5, snow: false },
  { id: 'sun_fire_1', type: 'campfire', ...bankPos(-52.0, 1, 9.5), yaw: 0, snow: false },

  // --- Emerald Crossing Village & Grand Bridge (z ~ -74..-110) ---
  { id: 'em_gate_e', type: 'gate', ...bankPos(BRIDGE_Z, 1, 12.2), yaw: 1.57, snow: false },
  { id: 'em_gate_w', type: 'gate', ...bankPos(BRIDGE_Z, -1, 12.2), yaw: 1.57, snow: false },
  { id: 'em_hut_e1', type: 'house', ...bankPos(-78.0, 1, 14.5), yaw: -1.6, snow: false },
  { id: 'em_hut_e2', type: 'house', ...bankPos(-105.0, 1, 15.0), yaw: -1.4, snow: false },
  { id: 'em_hut_e3', type: 'house', ...bankPos(-84.0, 1, 21.0), yaw: -1.8, snow: false },
  { id: 'em_stall_e', type: 'stall', ...bankPos(-99.5, 1, 10.2), yaw: -1.55, color: 0xef4444, snow: false },
  { id: 'em_fire_e', type: 'campfire', ...bankPos(-84.0, 1, 11.0), yaw: 0, snow: false },
  { id: 'em_bench_e', type: 'bench', ...bankPos(-84.0, 1, 9.2), yaw: 0, snow: false },

  { id: 'em_hut_w1', type: 'house', ...bankPos(-80.0, -1, 14.5), yaw: 1.55, snow: false },
  { id: 'em_hut_w2', type: 'house', ...bankPos(-102.0, -1, 14.8), yaw: 1.4, snow: false },
  { id: 'em_stall_w', type: 'stall', ...bankPos(-86.5, -1, 11.0), yaw: 1.5, color: 0x10b981, snow: false },
  { id: 'em_fire_w', type: 'campfire', ...bankPos(-98.0, -1, 11.2), yaw: 0, snow: false },
  { id: 'em_bench_w', type: 'bench', ...bankPos(-98.0, -1, 9.4), yaw: 0, snow: false },

  // --- Frostwatch Snow Outpost Village (z ~ -245) ---
  { id: 'fw_hut_1', type: 'house', ...bankPos(-235.5, 1, 14.5), yaw: -1.5, snow: true },
  { id: 'fw_hut_2', type: 'house', ...bankPos(-255.0, 1, 14.5), yaw: -1.6, snow: true },
  { id: 'fw_stall_1', type: 'stall', ...bankPos(-238.0, 1, 7.5), yaw: -1.55, color: 0x38bdf8, snow: true },
  { id: 'fw_gate_1', type: 'gate', ...bankPos(-260.0, 1, 9.5), yaw: 0.1, snow: true },
  { id: 'fw_fire_1', type: 'campfire', ...bankPos(-252.0, 1, 9.5), yaw: 0, snow: true },
  { id: 'fw_bench_1', type: 'bench', ...bankPos(-252.0, 1, 7.8), yaw: 0, snow: true },

  // --- Glacier Harbor (z ~ -980) ---
  { id: 'gl_hut_1', type: 'house', ...bankPos(-972.0, 1, 14.0), yaw: -1.55, snow: true },
  { id: 'gl_stall_1', type: 'stall', ...bankPos(-973.0, 1, 8.2), yaw: -1.55, color: 0xf59e0b, snow: true },
  { id: 'gl_fire_1', type: 'campfire', ...bankPos(-986.0, 1, 9.5), yaw: 0, snow: true },
];

// Hunter Camp Tents & Campfires in Remote Forests & Snow Wilds
export const HUNTER_CAMPS = [
  { id: 'camp_south', ...bankPos(28, 1, 24), side: 1, snow: false },
  { id: 'camp_w1', ...bankPos(-42, -1, 22), side: -1, snow: false },
  { id: 'camp_e1', ...bankPos(-64, 1, 28), side: 1, snow: false },
  { id: 'camp_w2', ...bankPos(-128, -1, 24), side: -1, snow: false },
  { id: 'camp_e2', ...bankPos(-155, 1, 26), side: 1, snow: false },
  { id: 'camp_w3', ...bankPos(-188, -1, 25), side: -1, snow: false },
  { id: 'camp_snow1', ...bankPos(-215, 1, 24), side: 1, snow: true },
  { id: 'camp_snow2', ...bankPos(-285, -1, 24), side: -1, snow: true },
  { id: 'camp_snow3', ...bankPos(-345, 1, 26), side: 1, snow: true },
  { id: 'camp_snow4', ...bankPos(-415, -1, 26), side: -1, snow: true },
  { id: 'camp_mid1', ...bankPos(-520, 1, 25), side: 1, snow: true },
  { id: 'camp_j2', ...bankPos(-680, -1, 25), side: -1, snow: false },
  { id: 'camp_j3', ...bankPos(-790, 1, 26), side: 1, snow: false },
  { id: 'camp_gl1', ...bankPos(-910, -1, 25), side: -1, snow: true },
];

const VILLAGER_NAMES = [
  'Alden', 'Bryn', 'Cora', 'Dorian', 'Elara', 'Finn', 'Greta', 'Hal',
  'Iris', 'Joren', 'Kira', 'Lukas', 'Maeve', 'Nolan', 'Orla', 'Pip',
  'Quinn', 'Rhea', 'Sander', 'Talia', 'Ulric', 'Vera', 'Wren', 'Yara',
  'Zane', 'Freya', 'Milo', 'Sienna',
];

const VILLAGER_OUTFITS = [
  { tunic: 0x3f6212, pants: 0x292524, hair: 0x3b2314, skin: 0xe2b48b },
  { tunic: 0x9a3412, pants: 0x1e293b, hair: 0x1c1917, skin: 0xd9a074 },
  { tunic: 0x0f766e, pants: 0x334155, hair: 0x713f12, skin: 0xf1c7a5 },
  { tunic: 0x7c2d12, pants: 0x1c1917, hair: 0x451a03, skin: 0xc68c60 },
  { tunic: 0x1d4ed8, pants: 0x1e293b, hair: 0xa16207, skin: 0xebd0b4 },
  { tunic: 0x6b21a8, pants: 0x27272a, hair: 0x0f172a, skin: 0xd49d73 },
];

function makeVillager(idx, name, zone, pos, homePos, wanderRadius, sitBias = 0.25) {
  const outfit = VILLAGER_OUTFITS[idx % VILLAGER_OUTFITS.length];
  return {
    id: `villager_${idx}`,
    name,
    role: 'villager',
    zone,
    spawnPos: { ...pos },
    homePos: { ...homePos },
    wanderRadius,
    sitBias,
    maxHp: 60,
    outfit,
  };
}

// 28 Villagers across villages, docks, roads, and forests
export const VILLAGER_SPAWNS = [
  // Riverhaven Dock & Village (8)
  makeVillager(0, VILLAGER_NAMES[0], 'dock', { x: DOCK_MAX_X - 0.5, y: 0.74, z: DOCK_Z - 0.9 }, bankPos(-2.0, 1, 13.5), 7.5, 0.3),
  makeVillager(1, VILLAGER_NAMES[1], 'dock', bankPos(2.5, 1, 6.2), bankPos(13.5, 1, 12.2), 9.0, 0.2),
  makeVillager(2, VILLAGER_NAMES[2], 'village', bankPos(-11.0, 1, 10.5), bankPos(-2.0, 1, 13.5), 10.0, 0.4),
  makeVillager(3, VILLAGER_NAMES[3], 'village', bankPos(-13.0, 1, 12.5), bankPos(-20.5, 1, 11.5), 11.0, 0.35),
  makeVillager(4, VILLAGER_NAMES[4], 'village', bankPos(10.0, 1, 11.5), bankPos(13.5, 1, 12.2), 9.5, 0.25),
  makeVillager(5, VILLAGER_NAMES[5], 'road', bankPos(-25.0, 1, 8.5), bankPos(-20.5, 1, 11.5), 12.0, 0.15),
  makeVillager(6, VILLAGER_NAMES[6], 'village', bankPos(6.0, 1, 14.0), bankPos(13.5, 1, 12.2), 10.0, 0.3),
  makeVillager(7, VILLAGER_NAMES[7], 'forest', bankPos(-6.0, 1, 20.0), bankPos(-2.0, 1, 13.5), 11.0, 0.2),

  // Sunspire Road & Forest (4)
  makeVillager(8, VILLAGER_NAMES[8], 'road', bankPos(-40.0, 1, 7.5), bankPos(-56.0, 1, 10.5), 12.0, 0.18),
  makeVillager(9, VILLAGER_NAMES[9], 'forest', bankPos(-53.0, 1, 10.5), bankPos(-56.0, 1, 10.5), 10.0, 0.35),
  makeVillager(10, VILLAGER_NAMES[10], 'road', bankPos(-64.0, 1, 8.0), bankPos(-56.0, 1, 10.5), 11.0, 0.2),
  makeVillager(11, VILLAGER_NAMES[11], 'forest', bankPos(-32.0, -1, 10.0), bankPos(-80.0, -1, 11.5), 12.0, 0.22),

  // Emerald Crossing Village & Bridge (10)
  makeVillager(12, VILLAGER_NAMES[12], 'village', bankPos(-82.0, 1, 10.0), bankPos(-78.0, 1, 11.5), 11.0, 0.35),
  makeVillager(13, VILLAGER_NAMES[13], 'village', bankPos(-85.5, 1, 12.0), bankPos(-84.0, 1, 17.5), 10.5, 0.4),
  makeVillager(14, VILLAGER_NAMES[14], 'village', bankPos(-97.0, 1, 11.5), bankPos(-105.0, 1, 12.0), 10.0, 0.3),
  makeVillager(15, VILLAGER_NAMES[15], 'road', bankPos(-92.0, 1, 9.5), bankPos(-78.0, 1, 11.5), 14.0, 0.15),
  makeVillager(16, VILLAGER_NAMES[16], 'village', bankPos(-103.0, 1, 11.5), bankPos(-105.0, 1, 12.0), 10.0, 0.3),
  makeVillager(17, VILLAGER_NAMES[17], 'village', bankPos(-82.0, -1, 11.5), bankPos(-80.0, -1, 11.5), 10.0, 0.3),
  makeVillager(18, VILLAGER_NAMES[18], 'village', bankPos(-96.5, -1, 10.5), bankPos(-102.0, -1, 11.5), 11.0, 0.35),
  makeVillager(19, VILLAGER_NAMES[19], 'village', bankPos(-99.5, -1, 12.5), bankPos(-102.0, -1, 11.5), 10.0, 0.3),
  makeVillager(20, VILLAGER_NAMES[20], 'forest', bankPos(-118.0, 1, 13.0), bankPos(-105.0, 1, 12.0), 12.0, 0.2),
  makeVillager(21, VILLAGER_NAMES[21], 'forest', bankPos(-135.0, 1, 11.0), bankPos(-105.0, 1, 12.0), 12.0, 0.2),

  // Frostwatch Snow Village & Glacier Harbor (6)
  makeVillager(22, VILLAGER_NAMES[22], 'village', bankPos(-237.0, 1, 10.5), bankPos(-235.5, 1, 11.5), 9.0, 0.3),
  makeVillager(23, VILLAGER_NAMES[23], 'village', bankPos(-249.0, 1, 10.0), bankPos(-255.0, 1, 11.5), 9.5, 0.35),
  makeVillager(24, VILLAGER_NAMES[24], 'dock', bankPos(-244.0, 1, 6.2), bankPos(-235.5, 1, 11.5), 8.5, 0.25),
  makeVillager(25, VILLAGER_NAMES[25], 'village', bankPos(-253.0, 1, 11.0), bankPos(-255.0, 1, 11.5), 9.5, 0.3),
  makeVillager(26, VILLAGER_NAMES[26], 'road', bankPos(-266.0, 1, 9.5), bankPos(-255.0, 1, 11.5), 10.0, 0.2),
  makeVillager(27, VILLAGER_NAMES[27], 'dock', bankPos(-976.0, 1, 9.5), bankPos(-972.0, 1, 11.5), 8.5, 0.3),
];

// 10 Guards patrolling docks, gates, bridges, villages & roads
export const GUARD_SPAWNS = [
  {
    id: 'guard_0',
    name: 'Guard Marcus',
    role: 'guard',
    zone: 'dock',
    spawnPos: bankPos(1.5, 1, 4.2),
    patrolPoints: [bankPos(4.5, 1, 4.4), bankPos(-5.5, 1, 4.4), bankPos(-13.5, 1, 6.5)],
    maxHp: 130,
    attackDamage: 18,
  },
  {
    id: 'guard_1',
    name: 'Guard Helena',
    role: 'guard',
    zone: 'gate',
    spawnPos: bankPos(16.0, 1, 8.5),
    patrolPoints: [bankPos(17.5, 1, 7.0), bankPos(14.0, 1, 12.0), bankPos(9.0, 1, 10.5)],
    maxHp: 130,
    attackDamage: 18,
  },
  {
    id: 'guard_2',
    name: 'Guard Vance',
    role: 'guard',
    zone: 'village',
    spawnPos: bankPos(-22.0, 1, 8.0),
    patrolPoints: [bankPos(-18.0, 1, 7.5), bankPos(-28.0, 1, 9.0), bankPos(-15.0, 1, 13.0)],
    maxHp: 130,
    attackDamage: 18,
  },
  {
    id: 'guard_3',
    name: 'Guard Gareth',
    role: 'guard',
    zone: 'road',
    spawnPos: bankPos(-50.0, 1, 8.0),
    patrolPoints: [bankPos(-44.0, 1, 7.5), bankPos(-58.0, 1, 8.5), bankPos(-54.0, 1, 13.5)],
    maxHp: 135,
    attackDamage: 19,
  },
  {
    id: 'guard_4',
    name: 'Bridge Warden Cole',
    role: 'guard',
    zone: 'bridge',
    spawnPos: bankPos(BRIDGE_Z + 1.2, 1, 10.2),
    patrolPoints: [
      bankPos(BRIDGE_Z, 1, 10.5),
      { x: riverCenterX(BRIDGE_Z), y: 7.6, z: BRIDGE_Z },
      bankPos(BRIDGE_Z, -1, 10.5),
      bankPos(BRIDGE_Z, 1, 10.5),
    ],
    maxHp: 150,
    attackDamage: 22,
  },
  {
    id: 'guard_5',
    name: 'Guard Lyanna',
    role: 'guard',
    zone: 'gate',
    spawnPos: bankPos(-81.0, 1, 9.5),
    patrolPoints: [bankPos(-76.0, 1, 10.5), bankPos(-90.0, 1, 11.5), bankPos(-103.0, 1, 10.0)],
    maxHp: 135,
    attackDamage: 19,
  },
  {
    id: 'guard_6',
    name: 'Guard Thorne',
    role: 'guard',
    zone: 'bridge',
    spawnPos: bankPos(-95.0, -1, 10.5),
    patrolPoints: [bankPos(-84.0, -1, 10.5), bankPos(-92.0, -1, 11.5), bankPos(-103.0, -1, 10.5)],
    maxHp: 140,
    attackDamage: 20,
  },
  {
    id: 'guard_7',
    name: 'Guard Cassian',
    role: 'guard',
    zone: 'road',
    spawnPos: bankPos(-142.0, 1, 9.0),
    patrolPoints: [bankPos(-132.0, 1, 8.5), bankPos(-155.0, 1, 10.5)],
    maxHp: 135,
    attackDamage: 19,
  },
  {
    id: 'guard_8',
    name: 'Frost Guard Torin',
    role: 'guard',
    zone: 'gate',
    spawnPos: bankPos(-242.0, 1, 7.5),
    patrolPoints: [bankPos(-234.0, 1, 8.5), bankPos(-248.0, 1, 8.0), bankPos(-259.0, 1, 9.0)],
    maxHp: 145,
    attackDamage: 21,
  },
  {
    id: 'guard_9',
    name: 'Glacier Guard Erik',
    role: 'guard',
    zone: 'dock',
    spawnPos: bankPos(-978.0, 1, 7.5),
    patrolPoints: [bankPos(-972.0, 1, 7.5), bankPos(-985.0, 1, 7.5)],
    maxHp: 145,
    attackDamage: 21,
  },
];

// 6 Merchants at marketplaces, docks, and camps
export const MERCHANT_SPAWNS = [
  {
    id: 'merchant_0',
    name: 'Lyra the Trader',
    shopTitle: 'Riverhaven Dock Provisions',
    role: 'merchant',
    zone: 'dock',
    spawnPos: bankPos(9.2, 1, 5.4),
    homePos: bankPos(9.2, 1, 6.4),
    facingYaw: Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0xd97706,
  },
  {
    id: 'merchant_1',
    name: 'Bram the Fletcher',
    shopTitle: 'Riverhaven Armory & Bows',
    role: 'merchant',
    zone: 'market',
    spawnPos: bankPos(-15.5, 1, 5.8),
    homePos: bankPos(-15.5, 1, 6.8),
    facingYaw: Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0x0284c7,
  },
  {
    id: 'merchant_2',
    name: 'Rowan the Armorer',
    shopTitle: 'Emerald Crossing Outfitter',
    role: 'merchant',
    zone: 'market',
    spawnPos: bankPos(-99.5, 1, 8.4),
    homePos: bankPos(-99.5, 1, 9.4),
    facingYaw: Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0xb91c1c,
  },
  {
    id: 'merchant_3',
    name: 'Mira the Alchemist',
    shopTitle: 'Westbank Elixirs & Relics',
    role: 'merchant',
    zone: 'market',
    spawnPos: bankPos(-86.5, -1, 9.2),
    homePos: bankPos(-86.5, -1, 10.2),
    facingYaw: -Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0x059669,
  },
  {
    id: 'merchant_4',
    name: 'Kael Frost-Peddler',
    shopTitle: 'Frostwatch Supply Post',
    role: 'merchant',
    zone: 'camp',
    spawnPos: bankPos(-238.0, 1, 5.7),
    homePos: bankPos(-238.0, 1, 6.7),
    facingYaw: Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0x0369a1,
  },
  {
    id: 'merchant_5',
    name: 'Soren the Outfitter',
    shopTitle: 'Glacier Harbor Trading Post',
    role: 'merchant',
    zone: 'dock',
    spawnPos: bankPos(-973.0, 1, 6.4),
    homePos: bankPos(-973.0, 1, 7.4),
    facingYaw: Math.PI * 0.5,
    maxHp: 120,
    cloakColor: 0xb45309,
  },
];

// 14 Hostile Enemy Hunters patrolling forest & remote camps
const HUNTER_NAMES = [
  'Shadow Archer', 'Timber Stalker', 'Briar Poacher', 'Wildwood Raider',
  'Ashwood Hunter', 'Fang Scout', 'Frost Stalker', 'Glacier Poacher',
  'Whitepine Marksman', 'Tundra Raider', 'Rime Trapper', 'Deepwood Rogue',
  'Canopy Ambush', 'Northwind Raider',
];

export const HUNTER_SPAWNS = HUNTER_CAMPS.map((camp, idx) => ({
  id: `hunter_${idx}`,
  name: HUNTER_NAMES[idx % HUNTER_NAMES.length],
  role: 'hunter',
  zone: camp.snow ? 'snow_camp' : 'forest_camp',
  spawnPos: { x: camp.x + camp.side * 2.5, y: terrainHeight(camp.x + camp.side * 2.5, camp.z), z: camp.z + 2.2 },
  homePos: { x: camp.x, y: camp.y, z: camp.z },
  patrolRadius: 11 + (idx % 3) * 3,
  maxHp: camp.snow ? 4 : 3, // in arrow hits / scaled HP (say 75/95 HP, player arrow deals 25-35!)
  maxHpPoints: camp.snow ? 95 : 75,
  snow: camp.snow,
}));
