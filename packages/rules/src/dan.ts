import { BASE_LOOT_TIER, DAN_NUM, DANFANG_HERBS, DAN_TUNE, GUAN_FROM_GATE, GUAN_TIER, ZUO_DAY_EFF } from './config.ts';
import { ITEMS, YAO, item } from './content.ts';
import { type Player, gateOf, realmOf } from './player.ts';
import { resetDay } from './time.ts';

export const BASIC_PILL = 'dan_chongguandan';

export type BrewKind = 'tupo' | 'dujie' | 'guan';

export const TUPO_IDS: readonly string[] = YAO.filter((x) => x.cat === 'dan' && x.effect === 'tupo').sort((a, b) => a.tier - b.tier).map((x) => x.id);
export const DUJIE_IDS: readonly string[] = YAO.filter((x) => x.cat === 'dan' && x.effect === 'dujie').sort((a, b) => a.tier - b.tier).map((x) => x.id);

export const guanId = (gate: number): string | null => (gate >= GUAN_FROM_GATE && gate in GUAN_TIER ? `dan_guan_${gate}` : null);
export const guanFangId = (gate: number): string | null => (gate >= GUAN_FROM_GATE && gate in GUAN_TIER ? `fang_guan_${gate}` : null);

export function guanGateOf(id: string): number | null {
  const m = /^dan_guan_(\d)$/.exec(id);
  return m ? Number(m[1]) : null;
}

export function brewTier(pillId: string): number {
  const g = guanGateOf(pillId);
  return g !== null ? (DAN_NUM.brewTier[g] as number) : item(pillId).tier;
}

export function herbsNeed(pillId: string): number {
  const g = guanGateOf(pillId);
  return g !== null ? (DAN_NUM.guanHerbs[g] as number) : DANFANG_HERBS;
}

export const zhuyaoOf = (tier: number): string => (tier === 2 ? 'yao_zhuyao' : `yao_zhu_${Math.max(0, Math.min(5, tier))}`);

export function fangOf(pillId: string): string | null {
  if (pillId === BASIC_PILL) return null;
  const g = guanGateOf(pillId);
  if (g !== null) return guanFangId(g);
  const it = ITEMS.get(pillId);
  if (!it || it.cat !== 'dan' || (it.effect !== 'tupo' && it.effect !== 'dujie')) return null;
  return `fang_${pillId.slice(4)}`;
}

export function brewKind(pillId: string): BrewKind | null {
  const it = ITEMS.get(pillId);
  if (!it || it.cat !== 'dan') return null;
  if (it.effect === 'tupo' || it.effect === 'dujie' || it.effect === 'guan') return it.effect;
  return null;
}

export const BREW_IDS: readonly string[] = [...TUPO_IDS, ...DUJIE_IDS, ...Array.from({ length: 9 }, (_, g) => guanId(g)).filter((x): x is string => !!x)];

export const PILL_OF_FANG: ReadonlyMap<string, string> = new Map(BREW_IDS.map((id) => [fangOf(id), id]).filter((x): x is [string, string] => !!x[0]));

export const BONUS_FANG_AT: Readonly<Record<number, string>> = { 1: 'fang_xisuidan', 2: 'fang_zhujidan', 3: 'fang_shouxindan', 4: 'fang_bileidan', 5: 'fang_zixiaodan', 6: 'fang_zixiaodan', 7: 'fang_pileidan', 8: 'fang_pileidan' };

export function realmFangs(p: Pick<Player, 'inv'>, realm: number): string[] {
  return [guanFangId(realm), BONUS_FANG_AT[realm] ?? null].filter((x): x is string => !!x && (p.inv[x] ?? 0) < 1);
}

export function fangKnown(p: Pick<Player, 'inv' | 'maxLevel' | 'v15d'>, pillId: string): boolean {
  if (DAN_TUNE.off) return true;
  const f = fangOf(pillId);
  if (!f) return true;
  if ((p.inv[f] ?? 0) > 0) return true;
  if (p.v15d) return false;
  const realm = realmOf(p.maxLevel);
  const g = guanGateOf(pillId);
  if (g !== null) return g <= realm;
  return item(pillId).tier <= (BASE_LOOT_TIER[realm] as number) + 1;
}

export function guanNeed(p: Pick<Player, 'level'>): string | null {
  if (DAN_TUNE.off) return null;
  const g = gateOf(p.level);
  return g < 0 ? null : guanId(g);
}
export const guanHave = (p: Pick<Player, 'inv'>, id: string): number => p.inv[id] ?? 0;

export function shopDailyLimit(id: string): number | null {
  if (DAN_TUNE.off) return null;
  const it = ITEMS.get(id);
  if (!it || it.cat !== 'dan') return null;
  const e = it.effect;
  return e === 'tupo' || e === 'dujie' || e === 'zuo' ? DAN_NUM.shopLimit[e] as number : null;
}

export function shopBoughtToday(p: Pick<Player, 'shopDay'>, id: string, now: number): number {
  return p.shopDay && p.shopDay.day === resetDay(now) ? (p.shopDay.bought[id] ?? 0) : 0;
}

export function shopLeft(p: Pick<Player, 'shopDay'>, id: string, now: number): number | null {
  const lim = shopDailyLimit(id);
  return lim === null ? null : Math.max(0, lim - shopBoughtToday(p, id, now));
}
export function shopNote(p: Pick<Player, 'shopDay'>, id: string, qty: number, now: number): void {
  const day = resetDay(now);
  if (!p.shopDay || p.shopDay.day !== day) p.shopDay = { day, bought: {} };
  p.shopDay.bought[id] = (p.shopDay.bought[id] ?? 0) + qty;
}

export function zuoTakenToday(p: Pick<Player, 'zuoDay'>, now: number): number {
  return p.zuoDay && p.zuoDay.day === resetDay(now) ? p.zuoDay.n : 0;
}

export function zuoEfficacy(p: Pick<Player, 'zuoDay'>, now: number): number {
  if (DAN_TUNE.off) return 1;
  return (ZUO_DAY_EFF[zuoTakenToday(p, now)] as number | undefined) ?? 0;
}
export function zuoNote(p: Pick<Player, 'zuoDay'>, now: number): void {
  const day = resetDay(now);
  p.zuoDay = { day, n: zuoTakenToday(p, now) + 1 };
}

export function zhuyaoOwned(p: Pick<Player, 'inv'>, minTier: number): string[] {
  return [0, 1, 2, 3, 4, 5].filter((t) => t >= minTier).map(zhuyaoOf).filter((id) => (p.inv[id] ?? 0) > 0);
}
