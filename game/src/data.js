// Lanternwater — species, tackle and tuning data. All names/art are original.

export const SPECIES = [
  // id, name, rarity 0..4, min/max length cm, base coins, body, belly, fin, pattern, depth 0 shallow..1 deep, fight
  { id:'minnow',  name:'Pale Minnow',      rarity:0, len:[6,14],   coins:3,   body:'#b9c8c9', belly:'#eef4f2', fin:'#8fa9ad', pattern:'plain',  depth:0.15, fight:0.25 },
  { id:'perch',   name:'Ember Perch',      rarity:0, len:[14,30],  coins:8,   body:'#d98a4b', belly:'#f6ddae', fin:'#a85a2c', pattern:'stripes',depth:0.35, fight:0.45 },
  { id:'dace',    name:'Silver Dace',      rarity:0, len:[12,26],  coins:7,   body:'#a9bfd4', belly:'#f2f6fa', fin:'#74889e', pattern:'plain',  depth:0.3,  fight:0.4 },
  { id:'catfish', name:'Mudwhisker',       rarity:1, len:[30,62],  coins:18,  body:'#5d6b5a', belly:'#c9cdb4', fin:'#42503f', pattern:'spots',  depth:0.85, fight:0.8 },
  { id:'trout',   name:'Lantern Trout',    rarity:1, len:[24,48],  coins:22,  body:'#7fae8e', belly:'#f3e3b3', fin:'#c96f4a', pattern:'spots',  depth:0.5,  fight:0.75 },
  { id:'pike',    name:'Reed Pike',        rarity:1, len:[38,78],  coins:26,  body:'#6d8a4f', belly:'#e6e8c8', fin:'#4c6636', pattern:'spots',  depth:0.55, fight:0.95 },
  { id:'koi',     name:'Paper Koi',        rarity:2, len:[26,52],  coins:45,  body:'#f2ede2', belly:'#ffffff', fin:'#e08a5a', pattern:'patches',depth:0.4,  fight:0.7 },
  { id:'eel',     name:'Velvet Eel',       rarity:2, len:[45,95],  coins:52,  body:'#4a4a72', belly:'#9a9ac4', fin:'#34345a', pattern:'eel',    depth:0.9,  fight:1.05 },
  { id:'sturgeon',name:'Old Cartographer', rarity:3, len:[70,130], coins:110, body:'#7a7466', belly:'#d8d2c2', fin:'#57503f', pattern:'plates', depth:0.95, fight:1.35 },
  { id:'moonfish',name:'Moonmoth Fish',    rarity:3, len:[20,40],  coins:130, body:'#cfd8f2', belly:'#ffffff', fin:'#8fa3dd', pattern:'glow',   depth:0.45, fight:0.9 },
  { id:'ember',   name:'Cinder Koi',       rarity:4, len:[30,58],  coins:240, body:'#3a2c33', belly:'#8a4a3a', fin:'#e06a35', pattern:'glow',   depth:0.7,  fight:1.25 },
  { id:'king',    name:'The Lantern King', rarity:4, len:[60,110], coins:420, body:'#caa53d', belly:'#f7e7ae', fin:'#a87f24', pattern:'crown',  depth:0.8,  fight:1.6 },
];

export const RARITY = [
  { label:'Common',    color:'#cfd8e3' },
  { label:'Uncommon',  color:'#8fd49a' },
  { label:'Rare',      color:'#7db8f0' },
  { label:'Epic',      color:'#c99af0' },
  { label:'Legendary', color:'#ffc95e' },
];

export const RODS = [
  { name:'Willow Switch',  price:0,   power:1.0,  reel:1.0,  note:'A bent branch and hope.' },
  { name:'Cedar Rod',      price:60,  power:1.18, reel:1.15, note:'Casts farther, reels steadier.' },
  { name:'Glasswater Rod', price:160, power:1.38, reel:1.32, note:'Feather-light, surge-proof grip.' },
  { name:'Kingfisher Rod', price:340, power:1.6,  reel:1.55, note:'Sings when a legend bites.' },
];

export const LINES = [
  { name:'Twine',          price:0,   strength:1.0,  note:'Snaps if you bully it.' },
  { name:'Braided Silk',   price:50,  strength:1.35, note:'Forgives a hard surge.' },
  { name:'Moonthread',     price:150, strength:1.8,  note:'Nearly unbreakable.' },
];

export const BAITS = [
  { id:'crumb',  name:'Bread Crumb',   price:0,  pack:99, luck:0,    note:'Free, and the minnows know it.' },
  { id:'worm',   name:'Garden Worms',  price:12, pack:8,  luck:0.35, note:'+luck, faster bites. Pack of 8.' },
  { id:'glow',   name:'Glow Grubs',    price:35, pack:6,  luck:0.8,  note:'Draws rare fish up. Pack of 6.' },
  { id:'feast',  name:'Festival Feast',price:80, pack:4,  luck:1.5,  note:'Legends cannot resist. Pack of 4.' },
];

export const EXTRAS = [
  { id:'lantern', name:'Paper Lantern', price:70,  note:'Dusk bites come faster; the dock glows.' },
  { id:'creel',   name:'Woven Creel',   price:90,  note:'Every catch is worth +15%.' },
  { id:'hat',     name:'Lucky Straw Hat',price:45, note:'Perfect hooks pay double bonus.' },
];

export const WEATHERS = [
  { id:'calm',   label:'Calm',        bite:1.0 },
  { id:'breeze', label:'Lake Breeze', bite:1.15 },
  { id:'rain',   label:'Soft Rain',   bite:1.35 },
];

export const GOAL_COINS = 400;
export const DAY_START = 6 * 60;    // 06:00 in minutes
export const DAY_END = 20 * 60;     // 20:00
export const DAY_SECONDS = 360;     // one day = six real minutes
