export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export const DAILY_RESET_HOUR = 5;
export const ENCOUNTER_HOUR = 20;

export const DANTIAN_CAP_MS = 12 * HOUR;
export const NEW_PLAYER_DANTIAN_FULL = true;

export const REALMS = ['练气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫'] as const;
export const LAYERS_PER_REALM = 4;
export const MAX_LEVEL = REALMS.length * LAYERS_PER_REALM - 1;

export function baseRate(level: number): number {
  const r = Math.floor(level / LAYERS_PER_REALM);
  const l = level % LAYERS_PER_REALM;
  return Math.round(60 * 1.38 ** r * (1 + 0.12 * l));
}

export const TARGET_DAYS = [1.5, 3.5, 6, 9, 11, 12.5, 14, 15, 17.5] as const;
export const LAYER_SHARE = [0.2, 0.23, 0.27, 0.3] as const;

export const DILIGENT_HOURS_PER_DAY = 19.7;

export const EXPECTED_ZUO_MULT = [1.05, 1.1, 1.18, 1.25, 1.33, 1.4, 1.48, 1.55, 1.6] as const;

export const REALM_CALIB = [1.0, 0.56, 1.08, 0.8, 0.64, 0.64, 0.55, 0.585, 0.52];

function round2sig(x: number): number {
  if (x <= 0) return 0;
  const p = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.round(x / p) * p;
}
export function need(level: number): number {
  const r = Math.floor(level / LAYERS_PER_REALM);
  const l = level % LAYERS_PER_REALM;
  const hours = (TARGET_DAYS[r] as number) * DILIGENT_HOURS_PER_DAY * (LAYER_SHARE[l] as number) * (REALM_CALIB[r] as number);
  return round2sig(hours * baseRate(level) * (EXPECTED_ZUO_MULT[r] as number));
}

export type GateKind = 'tupo' | 'xiao' | 'da' | 'xian';
export const GATES: readonly { kind: GateKind; strikes: number; base: number }[] = [
  { kind: 'tupo', strikes: 0, base: 0.6 },
  { kind: 'tupo', strikes: 0, base: 0.5 },
  { kind: 'tupo', strikes: 0, base: 0.4 },
  { kind: 'xiao', strikes: 3, base: 0.4 },
  { kind: 'xiao', strikes: 3, base: 0.35 },
  { kind: 'da', strikes: 6, base: 0.3 },
  { kind: 'da', strikes: 6, base: 0.25 },
  { kind: 'da', strikes: 6, base: 0.2 },
  { kind: 'xian', strikes: 9, base: 0.15 },
];
export const SUCCESS_CAP = 0.7;

export const GATE_FAIL_PITY = 0.05;
export const GATE_FAIL_PITY_MAX = 0.2;

export const GATE_WAIT_BONUS_PER_DAY = 0.02;
export const GATE_WAIT_BONUS_MAX = 0.1;
export const MAX_PILLS_PER_ATTEMPT = 2;
export const PILL_BONUS = [0.06, 0.1, 0.14, 0.18, 0.22, 0.28] as const;
export const GONGFA_JIE_BONUS = [0.02, 0.03, 0.05, 0.07, 0.09, 0.12] as const;
export const MO_JIE_PENALTY = 0.08;
export const TUPO_FAIL_LOSS = 0.1;
export const JIE_FAIL_LOSS = 0.3;

export const JIE_DEATH = { mid: 0.1, low: 0.3 } as const;
export const JIE_DYING_MID = 0.7;
export const JIE_CLASS_MULT: Record<GateKind, number> = { tupo: 0, xiao: 1, da: 1.4, xian: 1.8 };

export const HURT_MS = 12 * HOUR;
export const DYING_MS = 24 * HOUR;
export const HURT_RATE = 0.5;
export const HURT_POWER = 0.8;
export const DYING_POWER = 0.5;
export const MO_RATE = 1.2;

export const SAN_RATE = 1.1;

export const ZUO_PACE = 1.0;

export const NEWBIE_MS = 48 * HOUR;
export const REBIRTH_PROTECT_MS = 1 * DAY;
export const SHANE_ZHENG = 100;
export const SHANE_MO = -100;
export const MO_GONGFA_DAILY_SHANE = -2;

export const GONGFA_ZUO = [0.05, 0.1, 0.18, 0.3, 0.45, 0.65] as const;
export const GONGFA_DOU = [0.05, 0.1, 0.18, 0.3, 0.45, 0.65] as const;
export const GONGFA_YUN = [3, 5, 8, 12, 16, 22] as const;
export const GONGFA_SHANG = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4] as const;
export const MO_GONGFA_MULT = 1.25;

export function realmPower(level: number): number {
  return 100 * 2 ** (level / LAYERS_PER_REALM);
}
export const FABAO_BONUS = [0.05, 0.1, 0.18, 0.28, 0.4, 0.6] as const;
export const FABAO_DECAY = 0.5;

export type FabaoRole = 'gong' | 'shou' | 'qi';
export const FABAO_ROLE: Record<string, FabaoRole> = {
  jian: 'gong', dao: 'gong', qiang: 'gong', bian: 'gong', chi: 'gong', yin: 'gong', shan: 'gong', qin: 'gong',

  zhong: 'shou', ding: 'shou', ta: 'shou', san: 'shou', huan: 'shou',
  jing: 'qi', zhu: 'qi', hulu: 'qi', fan: 'qi', ling: 'qi', suo: 'qi',
};
export const FABAO_ROLE_NAME: Record<FabaoRole, string> = { gong: '攻伐', shou: '护身', qi: '奇门' };
export const FABAO_PER_ROLE = 2;

export const FABAO_GUARD = [0.08, 0.12, 0.18, 0.25, 0.33, 0.42] as const;
export const FABAO_GUARD_MAX = 0.6;

export const FABAO_YUN = [2, 3, 5, 8, 11, 15] as const;
export const CONSUMABLE_DECAY = 0.8;

export const DOU_FU = [0.05, 0.08, 0.12, 0.18, 0.25, 0.35] as const;

export const HU_BLOCKS = [1, 1, 2, 2, 3, 3] as const;

export const HU_WEAK_FROM_REALM = 4;
export const HU_WEAK_MAX_TIER = 1;

export const DUN_TO = ['dying', 'dying', 'hurt', 'hurt', 'safe', 'safe'] as const;
export const YUN_ITEM = [2, 3, 5, 8, 11, 15] as const;
export const LUCK_SIGMA = 0.73;
export const YUN_WEIGHT = 0.01;
export const ZHENG_VS_MO_BONUS = 0.1;

export const ZUO_DAN = [0.05, 0.08, 0.12, 0.18, 0.25, 0.35] as const;

export const HEAL_HURT_CUT_MS = 6 * HOUR;

export const HEAL_DYING_CUT_MS = [0, 0, 8 * HOUR, 16 * HOUR] as const;
export const ZUO_BUFF_MS = 24 * HOUR;

export const MIJING_GRADES = [
  { name: '小福地', hours: 4, lingshi: 60, items: 1 },
  { name: '洞天', hours: 8, lingshi: 120, items: 2 },
  { name: '大福地', hours: 12, lingshi: 200, items: 3 },
] as const;

export const REALM_BAND = [0, 0, 1, 1, 2, 2, 3, 3, 3] as const;
export const BAND_NAME = ['练气筑基', '金丹元婴', '化神炼虚', '合体以上'] as const;
export const LILIAN_FACTOR = 0.5;
export const LINGSHI_REALM_SCALE = 0.15;
export const ALONE_LINGSHI_MULT = 1.4;
export const LOSS_LINGSHI_KEEP = 0.6;
export const KICKED_LINGSHI = 0.3;

export const KICKED_ITEM_KEEP = 0.5;

export const KILL_HEALTHY_CHANCE = [0, 0, 0.15, 0.25] as const;

export const EARLY_BANDS = [0, 1] as const;
export const REVENGE_BONUS = 0.1;

export const SPOILS_MAX = 2;

export const BEAST_POWER_MULT = 1.25;
export const BEAST_LOSS_KEEP = 0.5;

export const SLAIN_DROP_PLAIN = 1;

export const SLAY_SHANE = { mo: 5, zheng: -10, san: -8, spare: 2 } as const;

export const CAL_EPOCH = '2025-01-01';
export const CAL_CAMP_WINDOW = 4;

export const CAL_LAYER_SHIFT = 0;

export const MI_DEPTHS = [

  { name: '浅探', stages: 2, hours: 1, boss: false },
  { name: '深入', stages: 3, hours: 2, boss: false },
  { name: '探到底', stages: 4, hours: 4, boss: true },
] as const;

export const MI_FULL_PER_DAY = 3;
export const MI_EXTRA_LOOT = 0.3;
export const MI_OLD_HOURS = [4, 8, 12] as const;

export const FIRST_TRIP_STEP_MIN = 1.5;
export const FIRST_TRIP_EASE = 0.25;

export const NPC_STAGE_REPEAT_MAX = 3;

export const GATE_SURE_BELOW = 1;

export const MI_LATE = { stages: 4, stepHours: 1.5, hours: 8 } as const;

export const STAGE_POWER = { beast: 0.57, array: 0.55, trap: 0.52, herb: 0.5, heart: 0.55, npc: 0.57, boss: 1.2 } as const;
export const STAGE_DEPTH_STEP = 0.08;

export const STAGE_SCRAPE_SHARE = 0.55;
export const BOSS_REPEL_SHARE = 0.6;

export const OPT_EFFECT = {

  safe: { pass: 0.06, loot: 0.8, shane: 0 },
  bold: { pass: -0.09, loot: 1.5, shane: 0 },

  shan: { pass: 0, loot: 1.0, shane: 3 },
  e: { pass: 0, loot: 1.3, shane: -3 },
} as const;

export const OPT_FIT_XINXING: Record<'safe' | 'bold' | 'shan' | 'e', Record<'jian' | 'ren' | 'kuang' | 'gui', number>> = {
  safe: { jian: 0, ren: 1, kuang: -1, gui: 1 },
  bold: { jian: 1, ren: -1, kuang: 1, gui: 0 },
  shan: { jian: 0, ren: 1, kuang: 0, gui: 0 },
  e: { jian: 0, ren: 0, kuang: 0, gui: 1 },
};
export const OPT_FIT_CAMP: Record<'shan' | 'e', Record<'zheng' | 'mo' | 'san', number>> = {
  shan: { zheng: 1, mo: -1, san: 0 },
  e: { zheng: -1, mo: 1, san: 0 },
};

export const OPT_FIT_PASS = 0.08;

export const CAMP_MATCH = 1.3;
export const PATH_MATCH_POW = 1.2;

export const THEME_CAT_MULT = 3;
export const THEME_LINGSHI_MULT = 1.5;

export const MI_LOOT = {
  early: [
    { lingshi: 1.9, items: 2.2 },
    { lingshi: 1.82, items: 4.1 },
    { lingshi: 1.0, items: 2.8 },
  ],
  late: { lingshi: 1.0, items: 3.05 },
} as const;

export const BOSS_LINGSHI_SHARE = 0.4;
export const BOSS_SIGNATURE_CHANCE = 0.5;

export const FAIL_ITEM_KEEP = 0.5;
export const FAIL_LINGSHI_KEEP = 0.7;

export const MEET_PER_STAGE = { early: 0.4, late: 0.07 } as const;

export const BOON_CHANCE = 0.7;
export const NPC_SHARE = 0.4;

export const CATCHUP_ZUO_PER_REALM = 0.5;
export const CATCHUP_ZUO_MAX = 1.5;
export const CATCHUP_GATE_PER_REALM = 0.05;
export const CATCHUP_GATE_MAX = 0.15;

export const CATCHUP_SHIELD_LAG = 2;

export const ZHIDIAN_HOURS = 2;
export const ZHIDIAN_SHANE = 1;
export const ZHIDIAN_GIVE_PER_DAY = 1;
export const ZHIDIAN_GET_PER_DAY = 2;

export const ENEMY_MAX = 6;
export const ENEMY_KEEP_MS = 14 * DAY;
export const PAIR_KILL_COOLDOWN_MS = 7 * DAY;
export const BOUNTY_MIN = 50;
export const BOUNTY_KEEP_MS = 7 * DAY;
export const BOUNTY_REFUND = 0.8;
export const XIONG_WINDOW_MS = 7 * DAY;
export const XIONG_KILLS = 3;
export const XIONG_BOUNTY_PER = 100;
export const XIONG_CLAIM_COOLDOWN_MS = 7 * DAY;
export const XIONG_MIN_REALM = 2;

export const CATCHUP_RATE = 3;
export const BASE_LOOT_TIER = [0, 0, 1, 1, 2, 2, 3, 3, 4] as const;

export const ORANGE_KEEP = 0.04;
export const LOOT_CATEGORY = [
  { cat: 'gongfa', w: 16 },
  { cat: 'fabao', w: 16 },

  { cat: 'pill', w: 36 },
  { cat: 'cao', w: 7 },
  { cat: 'fu', w: 18 },
  { cat: 'special', w: 3 },
] as const;

export const LOOT_PILL = [
  { e: 'gate', w: 81 },
  { e: 'zuo', w: 19 },
] as const;

export const LOOT_FU = [

  { e: 'dou', w: 44 },
  { e: 'yun', w: 35 },
  { e: 'hu', w: 12 },
  { e: 'dun', w: 9 },
] as const;
export const SPECIAL_LOOT = [
  { id: 'lunhui_zhu', w: 1 },
  { id: 'jiuzhuan_jindan', w: 2 },
  { id: 'bracelet', w: 2 },
] as const;

export const BRACELET_SLOTS = [10, 15, 20, 30, 40, 50] as const;

export const QIYU_MAX_PENDING = 3;
export const QIYU_NO_REPEAT_DAYS = 30;

export const ENCOUNTER_DAILY_CHANCE = 0.4;
export const ENCOUNTER_PAIR_COOLDOWN_MS = 7 * DAY;
export const ENCOUNTER_DECIDE_MS = 48 * HOUR;
export const KILL_SHANE = { zhengKillsMo: 5, moKillsZheng: -10, zhengSparesMo: 3, moSparesZheng: 2 } as const;
export const MAX_KILLED_PER_WEEK = 2;

export const ZHENG_MO_FIGHT_CHANCE = 0.25;

export const ZHAN_SUCCESS = 0.6;

export const SHOP_PRICE = {
  cao: [20, 110],
  fu: [30, 80],
  dan_tupo: [40, 120],
  dan_zuo: [30, 90],
  fabao: [80, 240],

  gongfa: [100, 300],
  bracelet_1: 600,
} as const;
export const SELL_RATIO = 0.5;

export function sellPriceByTier(tier: number): number {
  return Math.round(30 * 2.2 ** tier * SELL_RATIO);
}

export const JULING_HOURS = 1;
export const JULING_EFFICACY = [1, 0.7, 0.5, 0.3] as const;
export const JULING_MAX_PER_DAY = 5;
export const PAY_PRODUCTS = {
  juling: { name: '聚灵丹', priceCents: 0 },
  heal_hurt: { name: '疗伤 · 受伤立愈', priceCents: 0 },
  heal_dying: { name: '疗伤 · 濒死立愈', priceCents: 0 },
} as const;

export const RIKE_POOL = [
  { id: 'collect', w: 3 },
  { id: 'sit6', w: 2 },
  { id: 'mijing', w: 2 },
  { id: 'qiyu', w: 2 },
  { id: 'shop', w: 1 },
  { id: 'dan', w: 1 },
  { id: 'youli', w: 2 },
] as const;

export const RIKE_POOL_SECT = [
  { id: 'danfang', w: 2 },
  { id: 'gift', w: 1 },

  { id: 'tongmen', w: 1 },
] as const;
export const RIKE_COUNT = 3;
export const RIKE_SIT_MS = 6 * HOUR;
export const RIKE_LINGSHI = 25;
export const RIKE_BONUS_HOURS = 1;
export const RIKE_SHOP_MIN = 20;

export const SHIMEN_GONG = { caiqi: 8, collect: 8, sit6: 10, mijing: 12, qiyu: 10, shop: 6, dan: 8, youli: 12, danfang: 12, gift: 8, tongmen: 8 } as const;

export const SHIMEN_ALL_GONG = 10;

export const SHIMEN_RANKS = [
  { need: 0, realm: 0, price: 1, yueli: 0, hours: 0, zhuyao: 0 },

  { need: 36, realm: 0, price: 0.95, yueli: 40, hours: 0, zhuyao: 0 },

  { need: 120, realm: 0, price: 0.9, yueli: 60, hours: 0, zhuyao: 1 },
  { need: 360, realm: 1, price: 0.85, yueli: 90, hours: 0, zhuyao: 1 },
  { need: 1200, realm: 2, price: 0.8, yueli: 140, hours: 1, zhuyao: 2 },
] as const;

export const MIZANG = { rank: 3, days: 7, price: [600, 600, 800, 1000, 1100, 1200, 1300, 1400, 1500] as readonly number[] };

export const SHIMEN_UP = [
  null,
  { lingshi: 80, hours: 0, item: 'cao' },
  { lingshi: 120, hours: 2, item: 'fu' },
  { lingshi: 240, hours: 0, item: 'fabao' },
  { lingshi: 500, hours: 4, item: 'fabao' },
] as const;

export const SHIMEN_TASK_RANK = { danfang: 1, gift: 1, tongmen: 2 } as const;

export const SHIMEN_YUELI_DAYS = 7;

export const SHIMEN_FINE_MIN = 10;
export const SHIMEN_FINE_MULT = 2;

export const SHIMEN_OLD_START = [0, 120, 360, 360, 360, 360, 360, 360, 360] as const;

export const SHIMEN_TUNE = { off: false, yueli: 1, up: 1, price: 1, gong: 1 };

export const SHIMEN_NO_DISCOUNT_EFFECTS = ['tupo', 'dujie'] as const;

export const QIANDAO_CYCLE = 7;

export const QIANDAO_LINGSHI_RATE = 0.2;

export const YOULI_HOURS = [0.5, 2, 8] as const;
export const YOULI_LINGSHI_PER_HOUR = 8;

export const YOULI_ITEMS: Record<number, number> = { 0.5: 0.25, 2: 1, 8: 2.5 };
export const YOULI_RARE_PER_HOUR = 0.004;
export const YOULI_RECENT = 6;
export const YOULI_XIUWEI_FACTOR = 0.3;

export const BOARD_SHOW = 10;
export const BOARD_TITLES = {
  xiuwei: ['独断万古', '', ''],
  jin: ['一骑绝尘', '', ''],
  duobao: ['夺宝魁首', '寻宝圣手', '福缘深厚'],
  e: ['九幽魔君', '血手修罗', '笑面阎罗'],
  shan: ['九霄真君', '妙手菩萨', '慈眉金刚'],
} as const;

export const BOARD_BONUS = {
  xiuwei: [0, 0, 0],
  jin: [0, 0, 0],
  duobao: [0.3, 0.2, 0.1],
  e: [0.15, 0.1, 0.05],
  shan: [0.15, 0.1, 0.05],
} as const;

export const GIFT_PER_DAY = 1;

export const SHOP_BAND_PRICE_BASE = 60;

export const SHOP_GATE_PILL_MULT = 5;

export const QUIZ_QUESTIONS = 7;
export const QUIZ_SHANE_PER_POINT = 4;
export const QUIZ_SHANE_CLAMP = 40;

export const FABAO_MATCH = 1.5;

export const PATH_MATCH_CHANCE = 0.7;

export const INHERIT_EVERY_DAYS = 2;
export const INHERIT_HOUR = 12;
export const INHERIT_OPEN_MS = 24 * 3600_000;
export const INHERIT_PATH_BONUS = 2;
export const INHERIT_CONSOLE = 30;

export const QUIZ_EXTREME = 8;
export const QUIZ_RETRIES = 1;
export const DAOHAO_MIN = 2;
export const DAOHAO_MAX = 6;

export const ACTIVE_WINDOW_MS = 7 * DAY;
export const RUMOR_SHOW_MAX = 5;

export const RUMOR_PAGE_DAYS = 14;
export const RUMOR_JIE_MIN_GATE = 3;

export const GATE_ALLY_CHANCE = { friend: 0.35, npc_friend: 0.25, npc_sworn: 0.6 } as const;

export const GATE_HELP_EACH = 0.05;
export const GATE_HELP_MAX = 0.12;

export const GATE_FOE_CHANCE = { marked: 0.25, grudge: 0.25, npc_feud: 0.35 } as const;

export const GATE_FOE_PENALTY = 0.15;

export const GATE_HELPER_GUARD = 0.08;

export const GATE_VISIT_CAP = 0.82;

export const TEAM_POWER = 0.4;

export const LUNDAO_HOURS = 0.5;
export const LUNDAO_GIVE_PER_DAY = 1;
export const LUNDAO_GET_PER_DAY = 2;
export const LUNDAO_TRUST = 6;

export const RAID_MIN_LEVEL = 4;

export const RAID_PER_DAY = 2;
export const RAID_SAME_MS = 3 * DAY;

export const RAID_SHIELD_MS = 8 * HOUR;

export const RAID_HIT_PER_DAY = 1;
export const RAID_STREAK_DAYS = 2;

export const RAID_TAKE = 0.2;

export const RAID_LS_TAKE = 0.15;
export const RAID_LS_CAP_DAYS = 2;

export const RAID_LS_MIN = 60;

export const RAID_BULLY_SHANE = 2;
export const RAID_TAKE_CAP_HOURS = 2;

export const RAID_HOME_BONUS = 0.1;

export const RAID_HURT_MS = 2 * HOUR;
export const RAID_HEAVY_MS = 8 * HOUR;

export const RAID_SHANE = -3;

export const RAID_REVENGE_MS = 12 * HOUR;
export const RAID_REVENGE_BONUS = 0.1;

export const TEAM_NPC_JOIN = { sworn: 1, friend: 0.8, neutral: 0 } as const;

export const SHEN_THANKS = 0.1;
export const SHEN_TRUST = 6;

export const AID_POWER = 0.12;

export const AVENGER_MAX = 2;

export const VOW_DELAY_MS = 6 * HOUR;

export const AMENDS_BASE = 150;

export const MEDIATE_COOLDOWN_MS = 14 * DAY;

export const LOADOUT_CONSUMABLE_MAX = 8;

export const SWORN_BOSS_HELP = 0.1;

export const NPC_EVENT_CHANCE = 0.4;

export const QIYU_REVISIT_DAYS = 3;
export const QIYU_BIG_CHANCE = 0.5;
export const QIYU_BIG_MULT = 1.5;
export const QIYU_BAD_MULT = 0.5;

export const QIYU_NOON_HOUR = 13;

export const JIE3_FROM_GATE = 5;
export const JIE3_WEIGHTS = [0.2, 0.3, 0.5] as const;

export const JIE3_STRIKE_MAX = 0.97;
export const JIE3_PILL_MULT = 1.5;
export const JIE3_FABAO_BONUS = [0.06, 0.09, 0.13, 0.17, 0.22, 0.28] as const;
export const JIE3_GUARD_MULT = 2;

export const JIE3_FELL_DEATH = [0.6, 0.3, 0] as const;
export const JIE3_SAFE_DYING = [0.5, 0.25, 0] as const;

export const RUMOR_NPC_PER_DAY = 3;

export const RUMOR_JOIN_PER_DAY = 12;

export const NPC_REPAY = {
  fu: { betray: 0.45, cold: 0.15, grateful: 0 },
  ao: { betray: 0.03, cold: 0.5, grateful: 0.03 },
  bao: { betray: 0, cold: 0, grateful: 0.4 },
  ping: { betray: 0.02, cold: 0.08, grateful: 0.1 },
} as const;

export const NPC_REPAY_THIN = 0.1;

export const NPC_REPAY_FRIEND = 0.3;

export const NPC_TEAM_ROB = { fu: 0.3, ao: 0.05, bao: 0, ping: 0.03 } as const;

export const NPC_BETRAY_TAKE = 0.3;

export const NPC_GRATEFUL_GIFT = 0.8;

export const YUAN_MAX = 3;

export const YUAN_KEEP_MS = 10 * DAY;

export const YUAN_GAP_MS = [1 * DAY, 2 * DAY] as const;

export const YUAN_DEBT_BEG_MS = 7 * DAY;

export const YUAN_TRIES = 3;

export const YUAN_REPAY_EVERY_MS = 7 * DAY;

export const YUAN_REPAY_DAILY = 0.5;

export const YUAN_ASK_MS = 2 * DAY;

export const YUAN_SIEGE_AFTER_MS = 1 * DAY;
export const YUAN_SIEGE_GAP_MS = 3 * DAY;
export const YUAN_SIEGE_QUIET_MS = 14 * DAY;

export const SANGU_COLDS = 2;
export const SANGU_GIFT = 2;
export const SANGU_KEEP_MS = 21 * DAY;

export const BEG_AGAIN = 0.225;
export const BEG_GONE = 0.225;
export const BEG_AGAIN_TAKE = 0.1;
export const BEG_THANKS = 20;

export const BEG_MEM_MS = 30 * DAY;

export const YOULI_SEEN_KEEP = 80;

export const YOULI_MEET = 0.15;

export const YOULI_MEET_GIFT = 10;

export const QIYU_AFTER_DAYS = [3, 7] as const;

export const YOULI_REPAY_GAP_MS = 7 * DAY;

export const YUAN_SPROUT_EVERY_MS = 2 * HOUR;

export const CAIQI_POOL_MINUTES_LATER = 45;

export const CAIQI_MINUTES_LIANQI = (400 * 3) / 1500;

export const CAIQI_ZHOU = 12;
export const CAIQI_ZHOU_MULT = 3;

export const CAIQI_WU_CHANCE = 0.05;
export const CAIQI_WU_MULT = 10;

export const CAIQI_AVG_MULT = (1 + (CAIQI_ZHOU_MULT - 1) / CAIQI_ZHOU) * (1 + CAIQI_WU_CHANCE * (CAIQI_WU_MULT - 1));

export const CAIQI_PER_HOUR = 500;
export const CAIQI_POOL = 1500;
export const CAIQI_POOL_LATER = 500;
export const CAIQI_DRY = 0;

export const CAIQI_OLD = { pool: 400, poolLater: 36, minLianqi: 3, minLater: 1.5, refillHours: 8, zhongPct: 0.12 , zhongPct4: 0.2, zhongEq: 42 };
export const CAIQI_TUNE = { legacy: false };

export const CAIQI_PER_SEC = 6;
export const CAIQI_BURST = 18;
export const CAIQI_BATCH_MAX = 60;

export const LIANQI_IDLE = 0.5;

export const YOULI_FIRST_MS = 60_000;

export const BIWU_REST_MS = 15 * 60_000;

export const JIE_REST_MS = 2 * HOUR;

export const ZHU_FIGHT_REST_MS = 15 * 60_000;

export const ZHU_LIGHT_HURT_MS = HOUR;

export const STORY_FOE_K = {
  qiman: { base: 0.9, cang: 0.9, shi: 1.2, du: 0.85, luo: 0.95 },
  yelang: { base: 0.95, dai: 0.85, jiu: 0.9, xie: 1.1, luo: 0.95, tao: 0.95, liu: 0.9, lo: 0.75, hi: 1.25 },
  mofu: { base: 0.95, dai: 0.85 },
} as const;

export const STORY_FOE_K_OLD = {
  qiman: { base: 0.9, cang: 0.9, shi: 1.2, du: 0.9, luo: 1 },
  yelang: { base: 0.95, dai: 0.85, jiu: 0.9, xie: 1, luo: 1, tao: 1, liu: 1, lo: 0, hi: 99 },
  mofu: { base: 0.95, dai: 0.85 },
} as const;

export const STORY_FOE_GEAR = 0.1;
export const STORY_FIRST_MIN = 0.55;

export const STORY_BASE_GEAR = 1;

export const STORY_ODDS_RUNS = 400;

export const STORY_RETRY_K = 0.8;

export const ZHU_BANK_CAP = 0.5;

export function bankOverLingshi(level: number, xiuwei: number): number {
  return Math.round((Math.max(0, xiuwei) / baseRate(level)) * YOULI_LINGSHI_PER_HOUR * (1 + LINGSHI_REALM_SCALE * Math.floor(level / LAYERS_PER_REALM)));
}

export const ZHU_LAYER_SHARE = 0.3;
export const ZHU_RUMEN_SHARE = 0.16;

export const ZHU_CHONG_NEED = 3;

export const ZHU_DAN_ID = 'dan_zhujidan';
export const ZHU_YIN_ID = 'yin_jindan';

export const DAN_LIAN_HERBS = 3;
export const DAN_LIAN_RATE = 0.6;

export const YE_PWIN = 0.65;
export const YE_HELP = 0.1;

export const FOE_NOBODY = 0.85;

export const DANFANG_HERBS = 3;
export const DANFANG_RATE = 0.8;

export const SECT_BOON = {
  dou: 0.06,
  huHeal: 0.7,
  huJie: 0.03,
  yaoPill: 1.25,
  yaoLian: 0.15,
  yuanLundao: 1.5,
  yuanMate: 0.05,
  zhenHome: 0.15,
  zhenShield: 1.5,
  mingDying: 0.5,
  mingProtect: 2,
  sha: 1.15,
  shaLilian: 1.25,
  du: 1.5,
  duPower: 0.03,
  huo: 0.05,
  hunHours: 2,
  su: 1.15,
  duo: 1.3,
} as const;

export const SECT_EXPEL = 60;

export const SECT_EXPEL_GRACE_MS = 3 * DAY;
export const SECT_LATE_RATE = 0.5;

export const DAN_TUNE = { off: false };

export const FIX2_TUNE = { off: false };

export const FIX3_TUNE = { off: false };

export const ZHONG_MULT = 2;

export const FIX4_TUNE = { off: false,  step: false };

export const ZHONG_POOL_PCT_V3 = 0.12;
export const ZHONG_POOL_PCT_V4 = 0.2;
export const ZHONG_POOL_PCT = 0.14;

export const ZHONG_RIKE_PCT_V3 = 0.05;
export const ZHONG_MIJING_PCT_V3 = 0.05;
export const ZHONG_RIKE_PCT = 0.1;
export const ZHONG_MIJING_PCT = 0.15;

export const ZHONG_STEP_PCT = 0.4;
export const ZHONG_STEP_PCT_BIG = 0.5;

export const ZHONG_L4_FLOOR = 0.7;

export const DAN_NUM = {

  shopLimit: { tupo: 2, dujie: 1, zuo: 3 } as Record<string, number>,
  tupoMarkup: 3,
  dujieMarkup: 1.6,
  rateDanPill: 0.8,
  rateGuan: 0.75,
  guanTreasureP: 0.5,
  youliZhuyao: 0.08,

  guanRefund: 1,

  guanBonus: 0.05,

  tripZhuyao: 0.8,
  tripHerb: 1.5,
  lootCao: 12,
  lootZhuyao: 6,
  lootPill: 26,
  lootFang: 3,
  pillGate: 60,
  guanHerbs: { 2: 1, 3: 1, 4: 1, 5: 2, 6: 2, 7: 2, 8: 3 } as Record<number, number>,

  brewTier: { 2: 0, 3: 0, 4: 1, 5: 1, 6: 2, 7: 2, 8: 3 } as Record<number, number>,
};

export const ZUO_DAY_EFF = [1, 0.6, 0.3] as const;

export const GUAN_TIER: Record<number, number> = { 2: 2, 3: 2, 4: 3, 5: 3, 6: 4, 7: 4, 8: 5 };
export const GUAN_FROM_GATE = 2;

export function lootCategoryV15(): readonly { cat: string; w: number }[] {
  return [
    { cat: 'gongfa', w: 16 },
    { cat: 'fabao', w: 16 },
    { cat: 'pill', w: DAN_NUM.lootPill },
    { cat: 'cao', w: DAN_NUM.lootCao },
    { cat: 'zhuyao', w: DAN_NUM.lootZhuyao },
    { cat: 'fang', w: DAN_NUM.lootFang },
    { cat: 'fu', w: 18 },
    { cat: 'special', w: 3 },
  ];
}

export function lootPillV15(): readonly { e: string; w: number }[] {
  return [
    { e: 'gate', w: DAN_NUM.pillGate },
    { e: 'zuo', w: 100 - DAN_NUM.pillGate },
  ];
}

export const SHIMEN_UP_FANG: Record<number, string> = { 2: 'fang_xisuidan', 3: 'fang_jiangchendan', 4: 'fang_guan_2' };

export const TONGMEN_TUNE = { off: false };
export const TONGMEN = {

  fewMates: 3,

  qieDay: 3,
  qieGotDay: 3,

  qieWinHours: 0.5,
  qieLoseHours: 0.25,
  qieGongWin: 6,
  qieGongLose: 3,

  qieRealmGap: 1,

  zhiDay: 2,
  zhiGotDay: 2,
  zhiHours: 1,
  zhiGong: 8,
  zhiRankGap: 1,

  xuexiKillFineShare: 0.5,
  xuexiKillFineMin: 120,

  feudStep: 0.01,
  feudCap: 0.03,
  feudKeepDays: 14,
  feudMax: 5,

  rivalEdge: 0.01,

  mateYieldGain: 1,
} as const;

export const QUANFU_TUNE = { off: false };
export const QUANFU = {

  hours: [11, 19] as readonly number[],
  openHours: 2,

  minRealm: 1,

  acts: 6,
  gapMin: 6,

  base: 100,
  stance: { qiang: 1.2, you: 1.0, shou: 0.8 } as Record<string, number>,

  counter: { qiang: { xu: 1.5, chong: 0.7 }, you: { chong: 1.4, xi: 0.8 }, shou: { xi: 1.7 } } as Record<string, Record<string, number>>,

  shouNext: 1.15,

  moveMin: 15,

  powLo: 0.7,
  powHi: 1.6,

  jitter: 0.1,

  mateStep: 0.05,
  mateMax: 4,

  hpBase: 1200,
  hpPer: 600,

  helperShare: 0.4,

  attendActs: 2,
  topActs: 4,
  topN: 3,

  giveZhuyao: 0.2,
  giveHerb: 0.25,
  topZhuyao: 0.15,
  topFangP: 0.05,

  firstFangP: 0.25,

  gongAttend: 5,
  gongTop: 3,
  gongSect: 5,

  sectFloor: 3,

  claimHours: 36,
  claimDay: 2,
  claimZhuyao: 0.05,
  claimHerb: 0.05,

  claimFu: 0.5,
  claimGong: 4,

  duoShare: 0.18,
  duoCap: 120,
  duoMax: 2,
  duoGotMax: 2,

  botCome: 0.6,
  botActs: [2, 5] as readonly number[],
  botRight: 0.7,

  keepDays: 4,

  caiUnit: 3,
  caiAttend: 3,
  caiTop: 3,
  caiClaim: 1,
  caiNeed: 18,

  lingshiByRealm: [20, 20, 25, 30, 35, 40, 45, 50, 60] as readonly number[],
};

export const TUNE1 = { off: false, loseHurt: true, firstOdds: true, yueliZhuyao: true, mizang: true, ch1: true, quanfuCai: true, xuexiRaid: false };

export const TUNE1_XUEXI_RAID = 1.1;

export const TUNE1_FIRST = { base: 0.55, slope: 0.4, lo: 0.5, hi: 0.65 };

export const TUNE1_REST_MS = HOUR;
export const TUNE1_REST_YZT_MS = 2 * HOUR;

export const TUNE2: { off: boolean; zhuyao: 'stuck' | 'sparse' | 'old'; stuckDays: number; herbDays: number; giftDays: number } = { off: false, zhuyao: 'stuck', stuckDays: 6, herbDays: 12, giftDays: 3 };

export const SIDE_TUNE = { off: false, oneDay: false };
export const SIDE = {

  minLevel: 4,

  gapDays: 1,

  stepGapMs: 6 * 2 * HOUR,

  foeK: 1.0,

  gearTierPlus: 0,
};

export const FIX6A_TUNE = { off: false, gateSureAfter: 2, gateHurtMs: 2 * HOUR };

export const FIX6B_TUNE = {

  danBuy: true,

  quanfuKill: true,
  quanfuHpBase: 800,
  quanfuHpPer: 420,

  quanfuTitleMaxMs: 20 * HOUR,

  boardRules: true,

  boardMinDays: 3,

  boardShaneMin: 50,

  mainRegion: true,

  npcKin: true,

  sectNeutral: 5,
};

export const RIKE_FALLBACK = ['caiqi'] as const;

export const TAIL_TUNE = { off: false, rikeBankCap: 0.3 };
