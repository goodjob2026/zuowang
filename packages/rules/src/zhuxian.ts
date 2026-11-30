import type { GameEvent } from './events.ts';
import { type Player, registerZhuOver, addItem, autoLevel, bank, gateOf, grantXiuweiEx, markGateFull, realmOf, removeItem, setBenming, statusAt } from './player.ts';
import { applyShane } from './qiyu.ts';
import { sectById, sectJoin } from './sect.ts';
import { danfangStock } from './danfang.ts';
import { HOUR, DANFANG_HERBS, SHIMEN_RANKS, FIX2_TUNE, FIX4_TUNE, TUNE1, ZHONG_L4_FLOOR, ZHONG_STEP_PCT, ZHONG_STEP_PCT_BIG, ZHU_BANK_CAP, ZHU_CHONG_NEED, ZHU_DAN_ID, ZHU_LAYER_SHARE, ZHU_LIGHT_HURT_MS, ZHU_RUMEN_SHARE, TAIL_TUNE, baseRate, bankOverLingshi, need } from './config.ts';
import { ITEMS, YIN_ITEM_IDS, YING_ITEM_IDS, ZHU_SKEL, type SkelReward, type SkelStepRaw } from './content.ts';
import { grantGot, type SideGot } from './side.ts';
import { SeededRng, hashSeed } from './rng.ts';
import { signedToday } from './qiandao.ts';
import { rikeEnsure } from './rike.ts';
import { shimenEnsure, shimenSync } from './shimen.ts';

export type Feature = 'dantian' | 'bag' | 'gongfa' | 'youli' | 'shop' | 'qiyu' | 'shane' | 'gate' | 'duel' | 'sect' | 'dongfu' | 'mijing' | 'benming' | 'daoyou' | 'danfang' | 'rike' | 'boards' | 'npcs' | 'yuan';
export const ALL_FEATURES: readonly Feature[] = ['dantian', 'bag', 'gongfa', 'youli', 'shop', 'qiyu', 'shane', 'gate', 'duel', 'sect', 'dongfu', 'mijing', 'benming', 'daoyou', 'danfang', 'rike', 'boards', 'npcs', 'yuan'];

export type ZhuGoalBase =

  | { kind: 'caiqi'; zhou: number }

  | { kind: 'event'; event: string; n?: number; hours?: number; region?: string; fallback?: 'story' }

  | { kind: 'all'; events: string[] }

  | { kind: 'pick' }

  | { kind: 'manual' }

  | { kind: 'client'; key: string }

  | { kind: 'level'; level: number }

  | { kind: 'fight'; foe: { name: string; sub?: string; qi: string }; weak: number; weakBy?: WeakBy; weakByMore?: WeakBy[]; real?: 'rival' | 'any' | 'same'; n?: number }

  | { kind: 'task'; n: number }

  | { kind: 'story' }

  | { kind: 'gate'; dan: number }

  | { kind: 'ying'; need: string[] }

  | { kind: 'give'; to: string; from?: string[]; item?: string; fallback?: string }

  | { kind: 'wait'; hours: number };

export type WeakBy = { by: string; [choice: string]: number | string };
export type ZhuGoal =
  | ZhuGoalBase

  | { kind: 'vary'; by: string; map: Record<string, ZhuGoalBase>; dflt?: string; give?: Record<string, Record<string, number>> };

export interface ZhuBonus {
  lingshi?: number;
  xiuweiHours?: number;
  item?: string;

  itemN?: number;

  dan?: number;

  chong?: number;

  cost?: { lingshi?: number };

  got?: Record<string, string>;

  lose?: { from?: string[]; item?: string; chenghao?: string };
}

export interface ZhuPickDef extends ZhuBonus {
  shane: number;

  if?: Record<string, string[]>;
  hurt?: boolean;
  flag?: Record<string, number>;
}

export interface ZhuStep {
  id: string;

  chapter: 0 | 1 | 2 | 3 | 4;

  open: Feature[];
  goal: ZhuGoal;

  level?: number;

  full?: boolean;

  at?: number;

  lingshi?: number;
  xiuweiHours?: number;

  holdLevel?: boolean;

  give?: Record<string, number>;

  have?: (p: Player) => boolean;

  done?: (p: Player) => void;

  danOut?: string | Record<string, string>;

  state?: (p: Player, now: number) => number;

  sect?: string;

  seg?: string;

  if?: Record<string, string[]>;

  reward?: ZhuBonus;

  rewardBy?: { by: string; map: Record<string, ZhuBonus> };

  rewardByMore?: { by: string; map: Record<string, ZhuBonus> }[];

  flag?: Record<string, number>;

  picks?: Record<string, ZhuPickDef>;
}

export const ZHU_PICKS: Record<string, Record<string, ZhuPickDef>> = {

  c1_lifeiyu: { jiu: { shane: 5 }, guan: { shane: 0 }, xie: { shane: -5, lingshi: 60 } },

  c1_liuxin: { fan: { shane: 0, item: 'cao_zhitongsan', itemN: 2 }, xin: { shane: 0 } },

  c1_tanpai: { cang: { shane: 0 }, shi: { shane: 0, lingshi: 60 } },

  c1_beizhan: { luo: { shane: 0, item: 'gf_luo_yan_bu' }, zha: { shane: 0, item: 'gf_zha_yan_jian_pu' } },

  c1_yuzitong: { mie: { shane: 5, lingshi: 20 }, tao: { shane: 0, xiuweiHours: 2, hurt: true, lingshi: 30 }, liu: { shane: -10, xiuweiHours: 3 } },

  c1_zhangtie: { dai: { shane: 0 }, zang: { shane: 10, lingshi: 30 } },
};

const ZHU_PICKS_OLD: Record<string, Record<string, ZhuPickDef>> = {
  c1_liuxin: { fan: { shane: 0 }, xin: { shane: 0 } },
  c1_yuzitong: { mie: { shane: 5 }, tao: { shane: 0, xiuweiHours: 2, hurt: true }, liu: { shane: -10, xiuweiHours: 6 } },
  c1_zhangtie: { dai: { shane: 0 }, zang: { shane: 10 } },
};

const BEIZHAN: ZhuGoal = { kind: 'vary', by: 'c1_lifeiyu', dflt: 'guan', map: { jiu: { kind: 'pick' }, xie: { kind: 'pick' }, guan: { kind: 'event', event: 'danfang' } }, give: { guan: { cao_sanqi: 3 } } };

export const ZHU_COMMON: readonly ZhuStep[] = [

  { id: 'c1_koujue', chapter: 1, open: [], goal: { kind: 'caiqi', zhou: 1 }, level: 0, lingshi: 10, xiuweiHours: 1.5 },
  { id: 'c1_kaocha', chapter: 1, open: ['dantian'], goal: { kind: 'event', event: 'collect' }, level: 0, lingshi: 10, xiuweiHours: 1.5 },
  { id: 'c1_caiyao', chapter: 1, open: ['youli'], goal: { kind: 'event', event: 'youli_back' }, level: 0, lingshi: 20, xiuweiHours: 1.5 },
  { id: 'c1_xiaoping', chapter: 1, open: ['bag'], goal: { kind: 'event', event: 'loadout' }, level: 0, lingshi: 10, xiuweiHours: 1.5, give: { fu_hushenfu: 1 } },

  { id: 'c1_zhitong', chapter: 1, open: ['danfang'], goal: { kind: 'event', event: 'danfang' }, level: 1, lingshi: 20, xiuweiHours: 2.4, give: { cao_sanqi: 3 }, danOut: 'cao_zhitongsan' },
  { id: 'c1_lifeiyu', chapter: 1, open: ['qiyu', 'shane'], goal: { kind: 'pick' }, level: 1, at: 0.33, xiuweiHours: 2.4 },
  { id: 'c1_liuxin', chapter: 1, open: [], goal: { kind: 'pick' }, level: 1, at: 0.66, xiuweiHours: 2.4 },

  { id: 'c1_tanpai', chapter: 1, open: [], goal: { kind: 'pick' }, level: 2, xiuweiHours: 2.0, holdLevel: true },
  { id: 'c1_beizhan', chapter: 1, open: ['gongfa'], goal: BEIZHAN, level: 2, xiuweiHours: 6.4, danOut: { guan: 'fu_chanxiangsi' }, done: (p) => void (p.zhu && !['jiu', 'xie'].includes(p.zhu.picks.c1_lifeiyu ?? '') && (p.zhu.du = true)) },

  { id: 'c1_qiman', chapter: 1, open: ['duel'], goal: { kind: 'manual' }, level: 3, xiuweiHours: 1, rewardBy: { by: 'c1_tanpai', map: { cang: { lingshi: 30 } } } },
  { id: 'c1_yuzitong', chapter: 1, open: [], goal: { kind: 'pick' }, level: 3, xiuweiHours: 0.5 },
  { id: 'c1_zhangtie', chapter: 1, open: [], goal: { kind: 'pick' }, level: 3, xiuweiHours: 0.5 },

  { id: 'c1_yishu', chapter: 1, open: ['shop'], goal: { kind: 'event', event: 'gongfa_equip' }, level: 3, xiuweiHours: 0.5, give: { gf_chang_chun_zhengben: 1 } },
  { id: 'c1_yelang', chapter: 1, open: [], goal: { kind: 'manual' }, level: 3, at: 0.25, xiuweiHours: 1.4, done: (p) => void (p.zhu && (p.zhu.ling = true)) },
  { id: 'c1_lijia', chapter: 1, open: [], goal: { kind: 'event', event: 'youli_back' }, level: 3, at: 0.4, xiuweiHours: 1.4, rewardBy: { by: 'c1_liuxin', map: { xin: { lingshi: 30 } } } },
  { id: 'c1_mofu', chapter: 1, open: [], goal: { kind: 'manual' }, level: 3, at: 0.55, xiuweiHours: 1.4 },

  { id: 'c1_taman', chapter: 1, open: [], goal: { kind: 'all', events: ['shop_sell', 'shop_buy'] }, level: 3, at: 0.7, xiuweiHours: 1.2, give: { cao_sanqi: 1 }, lingshi: 60 },
  { id: 'c2_xuanzong', chapter: 2, open: ['sect'], goal: { kind: 'manual' }, level: 3, at: 0.85 },
];

export const JINDAN_XIUWEI_HOURS = 0;

const needHours = (lv: number): number => need(lv) / baseRate(lv);
const r2 = (x: number): number => Math.round(x * 100) / 100;
const ifBy = (r: SkelStepRaw): boolean => !!r.if;

function normGoal(g: { kind: string; [k: string]: unknown }): { kind: string; [k: string]: unknown } {
  if (g.kind === 'vary' && g.map && typeof g.map === 'object') return { ...g, map: Object.fromEntries(Object.entries(g.map as Record<string, { kind: string }>).map(([c, v]) => [c, normGoal(v)])) };
  if (g.kind === 'fight' && Array.isArray(g.weakBy)) {
    const [a, ...rest] = g.weakBy as unknown[];
    return { ...g, ...(a ? { weakBy: a } : { weakBy: undefined }), ...(rest.length ? { weakByMore: rest } : {}) };
  }
  return g;
}

export function buildSect(sect: string, raw: readonly SkelStepRaw[]): ZhuStep[] {
  const budget = new Map<number, { fixed: number; n: number }>();
  for (const r of raw) {
    const b = budget.get(r.level) ?? { fixed: 0, n: 0 };
    const ex = r.reward?.xiuweiHours;
    if (r.goal.kind === 'gate' || r.goal.kind === 'ying') {

    } else if (ex !== undefined) b.fixed += ex;
    else if (!ifBy(r)) b.n += 1;
    budget.set(r.level, b);
  }
  const share = (lv: number): number => {
    const b = budget.get(lv) ?? { fixed: 0, n: 0 };
    const total = (lv === 3 ? ZHU_RUMEN_SHARE : ZHU_LAYER_SHARE) * needHours(lv);
    return r2(Math.max(0, total - b.fixed) / Math.max(1, b.n));
  };
  return raw.map((r) => {
    const rw: SkelReward = r.reward ?? {};
    const rbs = (Array.isArray(r.rewardBy) ? r.rewardBy : r.rewardBy ? [r.rewardBy] : []).map((x) => ({ by: x.by, map: Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'by')) as Record<string, ZhuBonus> }));
    const st: ZhuStep = {
      id: r.id,
      chapter: r.seg === 'rumen' || r.seg === 'guan' ? 2 : /^j(1|2|3|4|final|guan)$/.test(r.seg) ? 4 : 3,
      sect,
      seg: r.seg,
      open: (r.open ?? []) as Feature[],
      goal: normGoal(r.goal) as unknown as ZhuGoal,
      level: r.level,
      ...(r.at !== undefined ? { at: r.at } : {}),
      ...(r.if ? { if: r.if } : {}),
      ...(r.give ? { give: r.give } : {}),
      ...(rw.lingshi ? { lingshi: rw.lingshi } : {}),

      ...(r.goal.kind === 'gate' || r.goal.kind === 'ying' ? {} : { xiuweiHours: rw.xiuweiHours ?? (/^j(1|2|3|4|final|guan)$/.test(r.seg) ? JINDAN_XIUWEI_HOURS : share(r.level)) }),
      ...(rw.item || rw.dan || rw.chong || rw.cost || rw.got || rw.lose ? { reward: { ...(rw.item ? { item: rw.item } : {}), ...(rw.itemN ? { itemN: rw.itemN } : {}), ...(rw.dan ? { dan: rw.dan } : {}), ...(rw.chong ? { chong: rw.chong } : {}), ...(rw.cost ? { cost: rw.cost } : {}), ...(rw.got ? { got: rw.got } : {}), ...(rw.lose ? { lose: rw.lose } : {}) } } : {}),
      ...(rbs[0] ? { rewardBy: rbs[0] } : {}),
      ...(rbs.length > 1 ? { rewardByMore: rbs.slice(1) } : {}),
      ...(r.flag ? { flag: r.flag } : {}),
      ...(r.picks ? { picks: Object.fromEntries(Object.entries(r.picks).map(([c, v]) => [c, { shane: 0, ...v } as ZhuPickDef])) } : {}),
      ...(r.danOut ? { danOut: r.danOut } : {}),
    };
    return st;
  });
}

export const ZHU_SECTS: Readonly<Record<string, readonly ZhuStep[]>> = Object.fromEntries(Object.entries(ZHU_SKEL).map(([id, raw]) => [id, [...ZHU_COMMON, ...buildSect(id, raw)]]));

export const ZHU_COMMON_N = ZHU_COMMON.length;
const INDEX = new Map(ZHU_COMMON.map((s, i) => [s.id, i] as const));
const XUANZONG_AT = INDEX.get('c2_xuanzong') as number;

export function zhuSeq(p: Pick<Player, 'sect' | 'expel'>): readonly ZhuStep[] {
  const id = p.sect ?? p.expel?.sect;
  return (id ? ZHU_SECTS[id] : undefined) ?? ZHU_COMMON;
}

export const commonIndex = (id: string): number => INDEX.get(id) ?? -1;
const ifOk = (z: NonNullable<Player['zhu']>, s: ZhuStep): boolean => !s.if || Object.entries(s.if).every(([k, cs]) => cs.includes(z.picks[k] ?? ''));

const ifOut = (z: NonNullable<Player['zhu']>, s: ZhuStep): boolean => !!s.if && Object.entries(s.if).some(([k, cs]) => z.picks[k] !== undefined && !cs.includes(z.picks[k] as string));

function skipIf(z: NonNullable<Player['zhu']>, seq: readonly ZhuStep[], i: number): number {
  while (seq[i] && !ifOk(z, seq[i] as ZhuStep)) i += 1;
  return i;
}

export function varyChoice(p: Pick<Player, 'zhu'>, s: ZhuStep): string | null {
  const g = s.goal;
  if (g.kind !== 'vary') return null;
  const c = p.zhu?.picks[g.by];
  return c !== undefined && Object.hasOwn(g.map, c) ? c : (g.dflt ?? Object.keys(g.map)[0] ?? null);
}

export function goalOf(p: Pick<Player, 'sect' | 'zhu'>, s: ZhuStep): ZhuGoalBase | null {
  if (s.sect && !p.sect) return null;
  if (s.goal.kind === 'vary') {
    const c = varyChoice(p, s);
    return c ? (s.goal.map[c] ?? null) : null;
  }
  return s.goal;
}

function picksOf(s: ZhuStep): Record<string, ZhuPickDef> | undefined {
  if (s.picks) return s.picks;
  if ((TUNE1.off || !TUNE1.ch1) && Object.hasOwn(ZHU_PICKS_OLD, s.id)) return ZHU_PICKS_OLD[s.id];
  return Object.hasOwn(ZHU_PICKS, s.id) ? ZHU_PICKS[s.id] : undefined;
}

export const zhuNew = (): NonNullable<Player['zhu']> => ({ at: 0, prog: 0, picks: {}, v: ZHU_VER });

export const ZHU_VER = 16;

const V14_IDS = ['c1_caiqi', 'c1_shougong', 'c1_shouzhuo', 'c1_fuxiu', 'c1_caiyao', 'c1_fangshi', 'c1_houyuan', 'c1_zhujidan', 'c1_ye', 'c1_chuzhi', 'c2_xuanzong', 'c2_baishi', 'c2_qianju', 'c2_shilian', 'c2_benming', 'c2_men1', 'c2_lundao', 'c2_rike', 'c2_men2', 'c2_danfang', 'c2_chaishi', 'c2_men3', 'c2_jiuzhang', 'c2_men4', 'c2_xiaobi', 'c2_jiedan'];

const V15_LEN = 34;

export function zhuAdopt(p: Player): void {
  if (p.zhu || p.npc) return;
  p.zhu = { at: XUANZONG_AT, prog: 0, picks: {}, old: true, v: ZHU_VER };
}

export function zhuMigrate(p: Player): boolean {
  const z = p.zhu;
  if (!z || z.v === ZHU_VER) return false;
  const oldTable = z.v === undefined;
  let secondChapter = false;
  let finished = false;
  if (oldTable) {
    const oldId = V14_IDS[z.at];
    if (oldId === undefined) finished = true;
    else if (oldId === 'c2_xuanzong') z.at = XUANZONG_AT;
    else if (oldId.startsWith('c2_')) secondChapter = true;
    else {
      z.at = XUANZONG_AT;
      z.prog = 0;
      z.old = true;
      delete z.seen;
    }
  } else if (z.at >= V15_LEN) finished = true;
  else if (z.at > XUANZONG_AT) secondChapter = true;
  z.v = ZHU_VER;
  if (finished || secondChapter) {
    const seq = zhuSeq(p);
    const ready = seq.length > ZHU_COMMON_N;
    z.prog = 0;
    delete z.seen;
    delete z.tail;
    if (!ready) {
      z.at = ZHU_COMMON_N;
      z.old = true;
    } else if (finished) {
      z.at = seq.length;
    } else {
      z.at = p.level >= 4 ? l1Start(seq) : ZHU_COMMON_N;
      z.at = skipIf(z, seq, z.at);
    }
  }
  return true;
}

function l1Start(seq: readonly ZhuStep[]): number {
  const i = seq.findIndex((s) => s.seg === 'l1');
  if (i >= 0) return i;
  const j = seq.findIndex((s, k) => k >= ZHU_COMMON_N && (s.level ?? 0) >= 4);
  return j >= 0 ? j : seq.length;
}

export function zhuStep(p: Player): ZhuStep | null {
  return p.zhu ? (zhuSeq(p)[p.zhu.at] ?? null) : null;
}

export const zhuDone = (p: Player): boolean => !!p.zhu && p.zhu.at >= zhuSeq(p).length;

registerZhuOver(zhuDone);

export function zhuPassed(p: Player, id: string): boolean {
  if (!p.zhu) return true;
  const i = zhuSeq(p).findIndex((s) => s.id === id);
  return i >= 0 && p.zhu.at > i;
}

export function featuresOf(p: Player): Feature[] {
  if (!p.zhu || p.zhu.old) return [...ALL_FEATURES];
  const out = new Set<Feature>((p.zhu.feat as Feature[] | undefined) ?? []);
  const seq = zhuSeq(p);
  for (let i = 0; i <= p.zhu.at && i < seq.length; i++) {
    const s = seq[i] as ZhuStep;

    if (i === p.zhu.at && s.level !== undefined && p.level < s.level) continue;
    if (s.if && !ifOk(p.zhu, s)) continue;
    for (const f of s.open) out.add(f);
  }

  if (p.zhu.at >= seq.length) for (const f of ALL_FEATURES) out.add(f);
  return ALL_FEATURES.filter((f) => out.has(f));
}
export const hasFeature = (p: Player, f: Feature): boolean => !p.zhu || !!p.zhu.old || featuresOf(p).includes(f);

export function zhuWait(p: Player): { level: number; full?: boolean; at?: number } | null {
  const s = zhuStep(p);
  if (!s) return null;
  if (s.level !== undefined && p.level < s.level) return { level: s.level };

  const at = s.at ?? (s.full ? 1 : undefined);
  if (at !== undefined && s.level !== undefined && p.level === s.level && p.xiuwei < at * need(p.level)) return at >= 1 ? { level: s.level, full: true } : { level: s.level, at };
  return null;
}

export function grantStory(p: Player, hours: number, now: number, out: GameEvent[], holdLevel = false): { got: number; banked: number } {
  const z = p.zhu;

  if (z && Number(z.hold ?? 0) > 0) {
    p.xiuwei += Math.floor(Number(z.hold));
    delete z.hold;
  }
  const r = grantXiuweiEx(p, hours, now, out, true, holdLevel);
  if (z && r.held > 0) z.hold = r.held;
  const bankable = !!z && !z.old && r.lost > 0 && gateOf(p.level) >= 0;
  if (!bankable || !z) return { got: r.got, banked: 0 };
  z.bank = Math.floor(Number(z.bank ?? 0)) + r.lost;
  return { got: r.got, banked: r.lost };
}

export function payBank(p: Player): { xiuwei: number; lingshi: number; over: number; rike?: number } | null {
  const z = p.zhu;
  if (!z) return null;
  const owed = Math.floor(Number(z.bank ?? 0));
  const rOwed = Math.floor(Number(z.rikeBank ?? 0));
  delete z.bank;
  delete z.rikeBank;
  if (owed <= 0 && rOwed <= 0) return null;
  const room = Math.max(0, Math.floor(ZHU_BANK_CAP * need(p.level)) - p.xiuwei);
  const pay = Math.min(Math.max(0, owed), room);
  const over = Math.max(0, owed) - pay;
  const lingshi = over > 0 ? bankOverLingshi(p.level, over) : 0;

  const rike = Math.min(Math.max(0, rOwed), room - pay);
  p.xiuwei += pay + rike;
  p.lingshi += lingshi;
  autoLevel(p, []);
  return { xiuwei: pay, lingshi, over, ...(rike > 0 ? { rike } : {}) };
}

export function rikeBankOn(p: Player): boolean {
  const z = p.zhu;
  return !TAIL_TUNE.off && !!z && !z.old && (p.level === 3 || p.level === 7) && p.xiuwei >= need(p.level);
}

export function rikeBankRoom(p: Player): number {
  if (!rikeBankOn(p) || !p.zhu) return 0;
  const cap = Math.floor(TAIL_TUNE.rikeBankCap * need(p.level + 1));
  return Math.max(0, cap - Math.floor(Number(p.zhu.bank ?? 0)) - Math.floor(Number(p.zhu.rikeBank ?? 0)));
}

export function rikeBankAdd(p: Player, amt: number): { banked: number; capped: boolean } {
  if (!rikeBankOn(p) || !p.zhu || amt <= 0) return { banked: 0, capped: false };
  const banked = Math.min(Math.floor(amt), rikeBankRoom(p));
  if (banked > 0) p.zhu.rikeBank = Math.floor(Number(p.zhu.rikeBank ?? 0)) + banked;
  return { banked, capped: banked < Math.floor(amt) };
}

export function danOutOf(p: Pick<Player, 'sect' | 'zhu' | 'level'>, s: ZhuStep | null): string | null {
  if (!s?.danOut || !p.zhu) return null;
  if (typeof s.danOut === 'string') return s.danOut;
  const c = varyChoice(p, s);
  return c !== null && Object.hasOwn(s.danOut, c) ? (s.danOut[c] as string) : null;
}

function giveItem(p: Player, id: string, n: number, out: GameEvent[]): void {
  addItem(p, id, n);
  if (YIN_ITEM_IDS.has(id) && p.zhu) p.zhu.yin = true;

  if (YING_ITEM_IDS.has(id) && p.zhu) (p.zhu.ying = { ...((p.zhu.ying as Record<string, number> | undefined) ?? {}), [id]: 1 });
  out.push({ kind: 'zhu_got', id, n });
}

function applyBonus(p: Player, b: ZhuBonus, now: number, out: GameEvent[], ev: GameEvent): void {
  if (b.lingshi) {
    p.lingshi += b.lingshi;
    ev.lingshi = ((ev.lingshi as number) ?? 0) + b.lingshi;
  }
  if (b.xiuweiHours) {
    const g = grantStory(p, b.xiuweiHours, now, out);
    ev.xiuwei = ((ev.xiuwei as number) ?? 0) + g.got;
    if (g.banked) ev.banked = ((ev.banked as number) ?? 0) + g.banked;
  }
  if (b.item) giveItem(p, b.item, b.itemN ?? 1, out);
  if (b.dan) giveItem(p, ZHU_DAN_ID, b.dan, out);
  if (b.chong && p.zhu) {
    p.zhu.chong = Number(p.zhu.chong ?? 0) + b.chong;
    out.push({ kind: 'zhu_chong', n: p.zhu.chong, add: b.chong });
  }
  if (applyExtra(p, b, String(ev.id ?? ''), now, out)) ev.loseNone = true;
}

export const pickVisible = (z: Pick<NonNullable<Player['zhu']>, 'picks'>, def: { if?: Record<string, string[]> }): boolean => !def.if || Object.entries(def.if).every(([k, cs]) => cs.includes(z.picks[k] ?? ''));

export function pickOpts(p: Pick<Player, 'zhu' | 'sect' | 'expel'>, s: ZhuStep): string[] {
  const t = picksOf(s);
  if (!t || !p.zhu) return [];
  return Object.keys(t).filter((c) => pickVisible(p.zhu as NonNullable<Player['zhu']>, t[c] as ZhuPickDef));
}

function applyExtra(p: Player, b: ZhuBonus, key: string, now: number, out: GameEvent[]): boolean {
  let loseNone = false;
  if (b.cost?.lingshi) {
    const pay = Math.min(Math.max(0, p.lingshi), Math.max(0, Math.floor(b.cost.lingshi)));
    p.lingshi -= pay;
    out.push({ kind: 'zhu_cost', lingshi: pay });
  }
  if (b.lose) {
    if (b.lose.item) {
      if (removeItem(p, b.lose.item)) out.push({ kind: 'zhu_lose', id: b.lose.item, name: ITEMS.get(b.lose.item)?.name ?? '' });
      else loseNone = true;
    } else if (b.lose.from?.length) {
      const c = Object.entries(p.inv)
        .filter(([id, n]) => n > 0 && b.lose?.from?.includes(ITEMS.get(id)?.cat ?? '') && !YING_ITEM_IDS.has(id) && !p.loadout.includes(id) && p.gongfa !== id && p.benming !== id)
        .sort((x, y) => (ITEMS.get(x[0])?.tier ?? 0) - (ITEMS.get(y[0])?.tier ?? 0) || x[0].localeCompare(y[0]))[0];
      if (c && removeItem(p, c[0])) out.push({ kind: 'zhu_lose', id: c[0], name: ITEMS.get(c[0])?.name ?? '' });
      else loseNone = true;
    }
    if (b.lose.chenghao) {
      const i = p.side ? p.side.titles.indexOf(b.lose.chenghao) : -1;
      if (p.side && i >= 0) {
        p.side.titles.splice(i, 1);
        out.push({ kind: 'zhu_lose', chenghao: b.lose.chenghao });
      } else loseNone = true;
    }
  }
  if (b.got) {
    const got: SideGot[] = grantGot(p, b.got, `zhu_${key}`, new SeededRng(hashSeed(`${p.id}:zhu:${key}:${now}`)));
    if (got.length) out.push({ kind: 'zhu_got2', id: key, got });
  }
  return loseNone;
}
const addFlags = (z: NonNullable<Player['zhu']>, f: Record<string, number> | undefined): void => {
  if (!f) return;
  const m = ((z.flags as Record<string, number> | undefined) ??= {});
  for (const [k, n] of Object.entries(f)) m[k] = (m[k] ?? 0) + n;
};

function giveSectFirst(p: Player, out: GameEvent[]): string | null {
  const gf = sectById(p.sect ?? '')?.gongfa[0];
  if (!gf || (p.inv[gf] ?? 0) > 0) return null;
  addItem(p, gf, 1);
  out.push({ kind: 'zhu_got', id: gf, n: 1, sect: true });
  return gf;
}

function grantStepBig(p: Player, amt: number, now: number, out: GameEvent[]): { got: number; banked: number } {
  const z = p.zhu;
  p.xiuwei += amt;
  const lost = autoLevel(p, out);
  markGateFull(p, now);
  const bankable = !!z && !z.old && lost > 0 && gateOf(p.level) >= 0;
  if (bankable && z) z.bank = Math.floor(Number(z.bank ?? 0)) + lost;
  return { got: Math.max(0, amt - lost), banked: bankable ? lost : 0 };
}

export const STEPS_RANK2: readonly string[] = ['hf_yanling', 'gw_chatan'];
export const STEPS_BENMING: readonly string[] = ['hf_jinguyuan', 'qy_xixue', 'ty_chuhai', 'gw_kuiniu', 'wd_kuiniu', 'lx_yangshi'];
function giveStoryPromises(p: Player, s: ZhuStep, now: number, out: GameEvent[], ev: GameEvent): void {
  if (FIX4_TUNE.off || !p.sect || p.npc) return;
  if (STEPS_RANK2.includes(s.id)) {
    const sh = shimenEnsure(p);
    const need2 = (SHIMEN_RANKS[1] as { need: number }).need;
    if (sh && sh.gong < need2) {
      sh.gong = need2;
      out.push(...shimenSync(p, now));
      ev.rank = 1;
    }
  }
  if (STEPS_BENMING.includes(s.id)) {
    const fabaos = Object.entries(p.inv)
      .filter(([id, n]) => n > 0 && ITEMS.get(id)?.cat === 'fabao')
      .sort((a, b) => Number(p.loadout.includes(b[0])) - Number(p.loadout.includes(a[0])) || (ITEMS.get(b[0])?.tier ?? 0) - (ITEMS.get(a[0])?.tier ?? 0) || a[0].localeCompare(b[0]));
    const pick = p.benming && (p.inv[p.benming] ?? 0) > 0 ? p.benming : (fabaos[0]?.[0] ?? null);
    if (pick && p.benming === pick) ev.benming = { id: pick, name: ITEMS.get(pick)?.name ?? '', already: true };
    else if (pick) {
      try {
        out.push(...setBenming(p, pick));
        ev.benming = { id: pick, name: ITEMS.get(pick)?.name ?? '' };
      } catch {
        ev.benmingNone = true;
      }
    } else ev.benmingNone = true;
  }
}

function pass(p: Player, now: number, out: GameEvent[]): void {
  const z = p.zhu as NonNullable<Player['zhu']>;
  for (let guard = 0; guard < 200; guard++) {
    const seq = zhuSeq(p);
    const s = seq[z.at] as ZhuStep;
    const ev: GameEvent = { kind: 'zhu_done', id: s.id };
    const n0 = out.length;
    if (s.lingshi) {
      p.lingshi += s.lingshi;
      ev.lingshi = s.lingshi;
    }
    out.push(ev);
    if (s.xiuweiHours) {
      const g = grantStory(p, s.xiuweiHours, now, out, !!s.holdLevel);
      ev.xiuwei = g.got;
      if (g.banked) ev.banked = g.banked;
    }

    if (typeof s.danOut === 'string' && !(s.goal.kind === 'event' && s.goal.event === 'danfang')) giveItem(p, s.danOut, 1, out);

    else if (typeof s.danOut === 'string' && YING_ITEM_IDS.has(s.danOut)) z.ying = { ...((z.ying as Record<string, number> | undefined) ?? {}), [s.danOut]: 1 };
    if (s.reward) applyBonus(p, { ...s.reward }, now, out, ev);
    const by = s.rewardBy ? z.picks[s.rewardBy.by] : undefined;
    if (s.rewardBy && by !== undefined && Object.hasOwn(s.rewardBy.map, by) && !((TUNE1.off || !TUNE1.ch1) && s.chapter === 1)) applyBonus(p, s.rewardBy.map[by] as ZhuBonus, now, out, ev);
    for (const rb2 of s.rewardByMore ?? []) {
      const c2 = z.picks[rb2.by];
      if (c2 !== undefined && Object.hasOwn(rb2.map, c2)) applyBonus(p, rb2.map[c2] as ZhuBonus, now, out, ev);
    }
    addFlags(z, s.flag);
    giveStoryPromises(p, s, now, out, ev);

    if (FIX4_TUNE.step && s.sect && /^l[1-4]$/.test(s.seg ?? '') && !p.npc) {
      const big = goalOf(p, s)?.kind === 'fight' || out.slice(n0).some((e) => e.kind === 'zhu_chong');
      const amt = Math.floor((big ? ZHONG_STEP_PCT_BIG : ZHONG_STEP_PCT) * need(p.level));
      if (amt > 0) {
        const g = grantStepBig(p, amt, now, out);
        ev.xiuwei = ((ev.xiuwei as number) ?? 0) + g.got;
        ev.zhong = g.got;
        if (g.banked) ev.banked = ((ev.banked as number) ?? 0) + g.banked;
      }
    }

    if (s.goal.kind === 'gate') giveSectFirst(p, out);

    if (goalOf(p, s)?.kind === 'fight' || (s.chapter === 1 && s.goal.kind === 'manual')) z.won = [...((z.won as string[] | undefined) ?? []), s.id];
    s.done?.(p);
    z.at = skipIf(z, seq, z.at + 1);
    z.prog = 0;
    delete z.seen;
    delete z.foeFix;
    delete z.since;
    const next = seq[z.at];

    if (FIX4_TUNE.step && s.sect && /^l[1-4]$/.test(s.seg ?? '') && !/^l[1-4]$/.test(next?.seg ?? '') && !p.npc) {
      const top = 4 + 3;
      let add = 0;
      let guard = 0;
      while (p.level < top && gateOf(p.level) < 0 && guard++ < 6) {
        add += Math.max(0, need(p.level) - p.xiuwei);
        p.xiuwei = need(p.level);
        autoLevel(p, out);
      }
      const floor = Math.floor(ZHONG_L4_FLOOR * need(p.level));
      if (p.level === top && p.xiuwei < floor) {
        add += floor - p.xiuwei;
        p.xiuwei = floor;
      }
      if (add > 0) {
        ev.xiuwei = ((ev.xiuwei as number) ?? 0) + add;
        ev.zhong = ((ev.zhong as number) ?? 0) + add;
      }
    }
    if (!next) {
      out.push({ kind: 'zhu_end' });

      out.push({ kind: 'zhu_jiezhang', sect: p.sect ?? null, flags: { ...((z.flags as Record<string, number> | undefined) ?? {}) }, picks: { ...z.picks }, chong: Number(z.chong ?? 0), yin: !!z.yin });
      return;
    }

    if (s.sect && s.chapter === 3 && next.chapter === 4) out.push({ kind: 'zhu_jiezhang', sect: p.sect ?? null, flags: { ...((z.flags as Record<string, number> | undefined) ?? {}) }, picks: { ...z.picks }, chong: Number(z.chong ?? 0), yin: !!z.yin });
    const got = enter(p, next, now);

    const later = next.level !== undefined && p.level < next.level;
    out.push({ kind: 'zhu_next', id: next.id, chapter: next.chapter, open: later ? [] : next.open, ...(got.length ? { got } : {}) });
    if (!next.have?.(p)) return;
  }
}

function enter(p: Player, s: ZhuStep, now: number): string[] {
  const got: string[] = [];
  if (s.have?.(p)) return got;
  const vc = varyChoice(p, s);
  const vg = vc && s.goal.kind === 'vary' ? s.goal.give?.[vc] : undefined;
  const give: Record<string, number> = { ...(s.give ?? vg ?? {}) };

  const gf = sectById(p.sect ?? '')?.gongfa[0];
  if (s.sect && s.goal.kind === 'event' && s.goal.event === 'gongfa_equip' && !s.give && gf) give[gf] = 1;
  for (const [id, n] of Object.entries(give)) {
    if (id === 'lingshi') {
      p.lingshi += n;
      continue;
    }
    const lack = n - (p.inv[id] ?? 0);
    if (lack > 0) {
      addItem(p, id, lack);
      got.push(id);
    }
  }

  if (!FIX2_TUNE.off && s.goal.kind === 'event' && s.goal.event === 'danfang' && danOutOf(p, s) !== null) {
    const have = danfangStock(p).reduce((a, x) => a + x.n, 0);
    if (have < DANFANG_HERBS) {
      addItem(p, 'cao_sanqi', DANFANG_HERBS - have);
      got.push('cao_sanqi');
    }
  }
  if (s.goal.kind === 'task') rikeEnsure(p, s.goal.n, now);

  if (s.goal.kind === 'give' && s.goal.item && !giveCandidates(p, s.goal).length) {
    addItem(p, s.goal.item, 1);
    got.push(s.goal.item);
  }
  if (s.goal.kind === 'give' && s.goal.fallback && !giveCandidates(p, s.goal).length) {
    addItem(p, s.goal.fallback, 1);
    got.push(s.goal.fallback);
  }
  return got;
}

export const EVENT_ALIAS: Record<string, string[]> = { tongmen_any: ['tongmen_qiecuo', 'tongmen_zhidian', 'tongmen_gift'], quanfu_any: ['quanfu_hit', 'quanfu_duo'] };

export function zhuTrack(p: Player, ev: GameEvent[], now: number): GameEvent[] {
  const out: GameEvent[] = [];
  const s = zhuStep(p);
  if (!s || !p.zhu) return out;

  const g = goalOf(p, s);
  if (!g) return out;

  const w = zhuWait(p);
  if (w && !(g.kind === 'level' && p.level >= g.level)) return out;
  let hit = !!s.have?.(p);
  if (g.kind === 'caiqi') {

    let capped = false;
    for (const e of ev) {
      if (e.kind !== 'caiqi') continue;
      p.zhu.prog += (e.zhou as number) || 0;
      if (e.full && !e.clicks) capped = true;
    }
    hit ||= p.zhu.prog >= g.zhou || capped;
  } else if (g.kind === 'event') {

    const want = g.event === 'danfang' ? danOutOf(p, s) : null;
    const kinds = EVENT_ALIAS[g.event] ?? [g.event];
    for (const e of ev) {
      if (!kinds.includes(e.kind) || (g.event === 'collect' && !((e.gain as number) > 0)) || (want && e.got !== want)) continue;

      if (g.hours !== undefined && Number(e.hours ?? 0) < g.hours) continue;
      if (g.region && e.region !== g.region) continue;
      p.zhu.prog += 1;
    }
    hit ||= p.zhu.prog >= (g.n ?? 1);
  } else if (g.kind === 'wait') {

    p.zhu.since ??= now;
    hit ||= now >= Number(p.zhu.since) + g.hours * HOUR;
  } else if (g.kind === 'task') {

    for (const e of ev) if (e.kind === 'rike_done') p.zhu.prog += 1;
    hit ||= p.zhu.prog >= g.n;
    if (!hit) rikeEnsure(p, g.n - p.zhu.prog, now);
  } else if (g.kind === 'all') {

    g.events.forEach((k, i) => {
      if (ev.some((e) => e.kind === k)) (p.zhu as NonNullable<Player['zhu']>).prog |= 1 << i;
    });
    if (s.state) p.zhu.prog |= s.state(p, now);
    hit ||= p.zhu.prog === (1 << g.events.length) - 1;
  } else if (g.kind === 'level') hit ||= p.level >= g.level;
  if (hit) pass(p, now, out);
  return out;
}

export function zhuPick(p: Player, id: string, choice: string, now: number): GameEvent[] {
  const s = zhuStep(p);
  if (!s || !p.zhu || s.id !== id || goalOf(p, s)?.kind !== 'pick') throw new Error('眼下没有这桩事');
  if (zhuWait(p)) throw new Error('修为还不够');

  const table = picksOf(s);
  const c = table && Object.hasOwn(table, choice) ? table[choice] : undefined;
  if (!c || !pickVisible(p.zhu, c)) throw new Error('没有这个选法');
  const out: GameEvent[] = [{ kind: 'zhu_pick', id, choice, shane: c.shane }];
  p.zhu.picks[id] = choice;
  if (c.item) {
    giveItem(p, c.item, c.itemN ?? 1, out);
  }
  if (c.dan) giveItem(p, ZHU_DAN_ID, c.dan, out);
  if (c.chong) {
    p.zhu.chong = Number(p.zhu.chong ?? 0) + c.chong;
    out.push({ kind: 'zhu_chong', n: p.zhu.chong, add: c.chong });
  }
  if (c.lingshi) {
    p.lingshi += c.lingshi;
    out.push({ kind: 'zhu_gain', lingshi: c.lingshi });
  }
  if (c.xiuweiHours) {
    const g = grantStory(p, c.xiuweiHours, now, out);
    out.push({ kind: 'zhu_gain', xiuwei: g.got, ...(g.banked ? { banked: g.banked } : {}) });
  }
  addFlags(p.zhu, c.flag);
  if (applyExtra(p, c, id, now, out)) out[0] = { ...(out[0] as GameEvent), loseNone: true };

  if (c.hurt && statusAt(p, now) === 'ok') {
    bank(p, now);
    p.status = 'hurt';
    p.statusUntil = now + ZHU_LIGHT_HURT_MS;
    out.push({ kind: 'status', status: 'hurt', until: p.statusUntil, ms: ZHU_LIGHT_HURT_MS });
  }
  pass(p, now, out);

  applyShane(p, c.shane, out, now);
  return out;
}

export function zhuAdvance(p: Player, id: string, now: number): GameEvent[] {
  const s = zhuStep(p);
  if (!s || !p.zhu || s.id !== id || goalOf(p, s)?.kind !== 'manual') return [];
  if (zhuWait(p)) return [];
  const out: GameEvent[] = [];
  pass(p, now, out);
  return out;
}

export function zhuComplete(p: Player, id: string, now: number): GameEvent[] {
  const s = zhuStep(p);
  if (!s || !p.zhu || s.id !== id || !goalOf(p, s)) return [];
  if (zhuWait(p)) return [];
  const out: GameEvent[] = [];
  pass(p, now, out);
  return out;
}

export function zhuSect(p: Player, id: string, now: number): GameEvent[] {
  const s = zhuStep(p);
  const first = !!s && s.id === 'c2_xuanzong';
  if (!first && !p.expel) throw new Error('眼下没有这桩事');
  if (first && zhuWait(p)) throw new Error('修为还不够');
  const had = first ? [] : featuresOf(p);
  const out = sectJoin(p, id, now);
  if (!p.renshe) {
    const k = p.zhu?.picks ?? {};
    const dong = k.c1_yuzitong === 'tao' || k.c1_yuzitong === 'liu' ? 'jing' : 'dong';
    const qing = k.c1_lifeiyu === 'jiu' ? 'qing' : k.c1_lifeiyu === 'xie' ? 'li' : k.c1_zhangtie === 'dai' ? 'qing' : 'li';
    p.renshe = `${p.xinxing}_${dong}_${qing}`;
    out.push({ kind: 'zhu_kanxiang', renshe: p.renshe });
  }
  if (first) {
    if (p.zhu) p.zhu.joined = id;
    pass(p, now, out);
  } else if (p.zhu) {

    const z = p.zhu;
    z.feat = [...new Set([...((z.feat as string[] | undefined) ?? []), ...had])];
    const seq = zhuSeq(p);
    const was = z.at;
    z.at = skipIf(z, seq, p.level >= 4 ? l1Start(seq) : ZHU_COMMON_N);
    z.prog = 0;
    delete z.seen;
    delete z.tail;

    if (p.level >= 4) giveSectFirst(p, out);
    const cur = seq[z.at];
    if (cur) {
      const got = enter(p, cur, now);
      out.push({ kind: 'zhu_next', id: cur.id, chapter: cur.chapter, open: cur.level !== undefined && p.level < cur.level ? [] : cur.open, ...(got.length ? { got } : {}), rejoin: true, from: was });
    }
  }
  return out;
}

export function zhuNote(p: Player, key: string, now: number, noMates = false): GameEvent[] {
  const s = zhuStep(p);
  if (!s || !p.zhu || zhuWait(p)) return [];
  const g = goalOf(p, s);

  const fallback = !!g && g.kind === 'event' && g.event === 'tongmen_any' && g.fallback === 'story' && noMates && s.id === key;
  if (!g || !(fallback || (g.kind === 'client' && g.key === key) || (g.kind === 'story' && s.id === key))) return [];
  const out: GameEvent[] = [];
  pass(p, now, out);

  if (fallback) {
    const d = out.find((e) => e.kind === 'zhu_done');
    if (d) d.npc = true;
  }
  return out;
}

export function zhuSeen(p: Player, id: string): void {

  if (id === '__tail') {
    if (p.zhu) delete p.zhu.tail;
    return;
  }

  if (p.zhu && zhuStep(p)?.id === id && !zhuWait(p)) p.zhu.seen = true;
}

export function zhuTail(p: Player, ev: GameEvent[]): void {
  if (!p.zhu) return;
  for (const e of ev) if (e.kind === 'zhu_done') (p.zhu.tail ??= []).push(e.id as string);
}

export const sideOfShane = (shane: number): 'zheng' | 'mo' => (shane >= 0 ? 'zheng' : 'mo');

export function danSources(p: Player): { id: string; done: boolean }[] {
  const z = p.zhu;
  if (!z) return [];
  const seq = zhuSeq(p);
  const gi = seq.findIndex((s) => s.goal.kind === 'gate');
  const out: { id: string; done: boolean }[] = [];
  seq.forEach((s, i) => {
    if (!s.sect || (gi >= 0 && i >= gi) || ifOut(z, s)) return;
    const by = s.rewardBy ? z.picks[s.rewardBy.by] : undefined;
    const pick = s.picks && z.picks[s.id] !== undefined ? s.picks[z.picks[s.id] as string] : undefined;

    const pickGives = s.picks ? (z.picks[s.id] !== undefined ? !!pick?.dan : Object.values(s.picks).some((x) => x.dan)) : false;
    const gives = (s.reward?.dan ?? 0) > 0 || s.danOut === ZHU_DAN_ID || pickGives || (by !== undefined && (s.rewardBy?.map[by]?.dan ?? 0) > 0) || (by === undefined && s.rewardBy && Object.values(s.rewardBy.map).some((x) => x.dan));
    if (gives) out.push({ id: s.id, done: z.at > i });
  });
  return out;
}

export function gateDanNeed(p: Pick<Player, 'sect' | 'expel'>): number {
  const g = zhuSeq(p).find((s) => s.goal.kind === 'gate')?.goal;
  return g && g.kind === 'gate' ? g.dan : 0;
}

export const danHave = (p: Pick<Player, 'inv'>): number => p.inv[ZHU_DAN_ID] ?? 0;

export interface LianXiu {

  full: boolean;

  cheng: number;

  onGate: boolean;
}

export function lianXiu(p: Pick<Player, 'level' | 'xiuwei'>): LianXiu {
  const n = need(p.level);
  const full = n > 0 && p.xiuwei >= n;
  return { full, cheng: full ? 10 : Math.max(0, Math.min(9, Math.floor((p.xiuwei / n) * 10 + 1e-9))), onGate: gateOf(p.level) >= 0 };
}

export interface YingItem {
  id: string;
  name: string;
  short: string;
  have: number;
}
export type Lian = ({ kind: 'dan'; have: number; need: number } | { kind: 'jie'; chong: number; chongNeed: number; yin: number; yinNeed: number } | { kind: 'ying'; items: YingItem[]; full: boolean }) & { xiu: LianXiu };

export function yingStep(p: Pick<Player, 'sect' | 'expel'>): { step: ZhuStep; i: number; need: string[] } | null {
  const seq = zhuSeq(p);
  const i = seq.findIndex((x) => x.goal.kind === 'ying');
  const g = i >= 0 ? (seq[i] as ZhuStep).goal : null;
  return g && g.kind === 'ying' ? { step: seq[i] as ZhuStep, i, need: g.need } : null;
}

export function yingItems(p: Pick<Player, 'sect' | 'expel' | 'zhu'>): YingItem[] {
  const y = yingStep(p);
  const rec = (p.zhu?.ying ?? {}) as Record<string, number>;
  return (y?.need ?? []).map((id) => ({ id, name: ITEMS.get(id)?.name ?? id, short: ITEMS.get(id)?.short ?? ITEMS.get(id)?.name ?? id, have: rec[id] ? 1 : 0 }));
}

export function yingSources(p: Player): Record<string, { id: string; done: boolean }[]> {
  const z = p.zhu;
  const out: Record<string, { id: string; done: boolean }[]> = {};
  const y = yingStep(p);
  if (!z || !y) return out;
  const seq = zhuSeq(p);
  for (const id of y.need) {
    out[id] = [];
    seq.forEach((s, i) => {
      if (i >= y.i || ifOut(z, s)) return;
      const rbAll = [...(s.rewardBy ? [s.rewardBy] : []), ...(s.rewardByMore ?? [])];
      const hitBy = rbAll.some((r2) => (z.picks[r2.by] !== undefined ? r2.map[z.picks[r2.by] as string]?.item === id : Object.values(r2.map).some((x) => x.item === id)));
      const gives = hitBy || s.reward?.item === id || s.danOut === id || Object.values(s.picks ?? {}).some((x) => x.item === id);
      if (gives) (out[id] as { id: string; done: boolean }[]).push({ id: s.id, done: z.at > i });
    });
  }
  return out;
}

export function giveCandidates(p: Player, g: { from?: string[]; item?: string; fallback?: string }): string[] {
  if (g.item) return (p.inv[g.item] ?? 0) > 0 ? [g.item] : [];
  const own = Object.entries(p.inv)
    .filter(([id, n]) => n > 0 && g.from?.includes(ITEMS.get(id)?.cat ?? '') && !YING_ITEM_IDS.has(id) && !p.loadout.includes(id) && p.gongfa !== id && p.benming !== id)
    .map(([id]) => id)
    .sort();

  return [...own, ...(g.fallback && (p.inv[g.fallback] ?? 0) > 0 ? [g.fallback] : [])];
}

export function zhuGive(p: Player, itemId: string | undefined, now: number): GameEvent[] {
  const s = zhuStep(p);
  const g = s ? goalOf(p, s) : null;
  if (!s || !p.zhu || !g || g.kind !== 'give') throw new Error('眼下没有这桩事');
  if (zhuWait(p)) throw new Error('修为还不够');
  const c = giveCandidates(p, g);
  const id = g.item ?? itemId;
  if (!id || !c.includes(id)) throw new Error(c.length ? '这一样送不得，另挑一件' : '身上没有能送的东西');
  removeItem(p, id);
  const out: GameEvent[] = [{ kind: 'zhu_give', id, name: ITEMS.get(id)?.name ?? '', to: g.to }];
  pass(p, now, out);
  return out;
}
export function zhuLian(p: Player): Lian | null {
  const z = p.zhu;
  if (!z || z.old) return null;
  const seq = zhuSeq(p);
  if (seq.length <= ZHU_COMMON_N) return null;
  const gi = seq.findIndex((s) => s.goal.kind === 'gate');
  if (gi >= 0 && z.at <= gi && p.level < 4 && z.at >= ZHU_COMMON_N) return { kind: 'dan', have: danHave(p), need: gateDanNeed(p), xiu: lianXiu(p) };

  const y = yingStep(p);
  if (y && p.level >= 8 && p.level <= 11 && z.at <= y.i) {
    const items = yingItems(p);
    return { kind: 'ying', items, full: items.every((x) => x.have > 0), xiu: lianXiu(p) };
  }
  if (p.level >= 4 && gateOf(p.level) <= 1 && p.level < 8) return { kind: 'jie', chong: Number(z.chong ?? 0), chongNeed: ZHU_CHONG_NEED, yin: z.yin ? 1 : 0, yinNeed: 1, xiu: lianXiu(p) };
  return null;
}

export function chongSources(p: Player): { id: string; done: boolean }[] {
  const z = p.zhu;
  if (!z) return [];
  const seq = zhuSeq(p);
  const out: { id: string; done: boolean }[] = [];
  seq.forEach((s, i) => {
    if (!s.sect || ifOut(z, s)) return;
    const by = s.rewardBy ? z.picks[s.rewardBy.by] : undefined;
    if ((s.reward?.chong ?? 0) > 0 || (by !== undefined && (s.rewardBy?.map[by]?.chong ?? 0) > 0)) out.push({ id: s.id, done: z.at > i });
  });
  return out;
}

export function yinSource(p: Player): { id: string; done: boolean } | null {
  const z = p.zhu;
  if (!z) return null;
  const seq = zhuSeq(p);
  const i = seq.findIndex((s) => !!s.reward?.item && YIN_ITEM_IDS.has(s.reward.item) && !ifOut(z, s));
  return i >= 0 ? { id: (seq[i] as ZhuStep).id, done: z.at > i } : null;
}

export function zhuView(p: Player): { id: string; chapter: number; prog: number; goal: ZhuGoal; wait: number | null; waitFull: boolean; waitAt: number | null; needSect: boolean; picks: Record<string, string>; realm: number; seen: boolean; old: boolean; bank: number; gate: boolean; fightN: number; lian: Lian | null; chapterFirst: boolean; chapterLast: boolean; opts: string[]; pending: boolean; since: number | null; giveInfo: { to: string; item: string | null; cands: { id: string; name: string; icon: string }[] } | null; yingInfo: { items: YingItem[]; sources: Record<string, { id: string; done: boolean }[]> } | null } | { done: true; picks: Record<string, string>; lian: Lian | null; end: string | null } | null {
  if (!p.zhu) return null;
  const s = zhuStep(p);

  if (!s) return { done: true, picks: p.zhu.picks, lian: zhuLian(p), end: yingStep(p) && p.level >= 12 ? '元婴之后，下一卷未开' : null };
  const z = p.zhu;

  const g = goalOf(p, s);
  const fg = g?.kind === 'fight' ? g : null;

  return { id: s.id, chapter: s.chapter, prog: z.prog, goal: g ?? s.goal, wait: zhuWait(p)?.level ?? null, waitFull: !!zhuWait(p)?.full, waitAt: zhuWait(p)?.at ?? null, needSect: !g, picks: z.picks, realm: realmOf(p.level), seen: !!z.seen, old: !!z.old, bank: Math.floor(Number(z.bank ?? 0)), gate: s.goal.kind === 'gate' || s.goal.kind === 'ying', fightN: fg ? (fg.n ?? 1) : 0, lian: zhuLian(p), chapterFirst: chapterFirst(p, s), chapterLast: chapterLast(p, s),
    opts: pickOpts(p, s), pending: false, since: z.since === undefined ? null : Number(z.since),
    giveInfo: g?.kind === 'give' ? { to: g.to, item: g.item ?? null, cands: giveCandidates(p, g).map((id) => ({ id, name: ITEMS.get(id)?.name ?? id, icon: ITEMS.get(id)?.icon ?? '' })) } : null,
    yingInfo: g?.kind === 'ying' ? { items: yingItems(p), sources: yingSources(p) } : null };
}

export function chapterFirst(p: Pick<Player, 'sect' | 'expel' | 'zhu'>, s: ZhuStep): boolean {
  if (s.chapter === 1) return s.id === 'c1_koujue';
  if (!s.sect || !p.zhu) return false;
  return zhuSeq(p).find((x) => x.sect && x.chapter === s.chapter && !ifOut(p.zhu as NonNullable<Player['zhu']>, x)) === s;
}
export function chapterLast(p: Pick<Player, 'sect' | 'expel' | 'zhu'>, s: ZhuStep): boolean {
  if (s.chapter === 1) return s.id === 'c1_taman';
  if (!s.sect) return false;
  if (s.chapter === 2) return s.goal.kind === 'gate';

  let last: ZhuStep | null = null;
  for (const x of zhuSeq(p)) if (x.sect && x.chapter === s.chapter && !(p.zhu && ifOut(p.zhu, x))) last = x;
  return last === s;
}

export function takeDan(p: Player, n: number): boolean {
  if (danHave(p) < n) return false;
  removeItem(p, ZHU_DAN_ID, n);
  return true;
}

export function jiedanMissing(p: Player): { chong: number; yin: boolean } | null {
  const z = p.zhu;
  if (!z || z.old || gateOf(p.level) !== 1) return null;
  const chong = Math.max(0, ZHU_CHONG_NEED - Number(z.chong ?? 0));
  const yin = !z.yin;
  return chong > 0 || yin ? { chong, yin } : null;
}
