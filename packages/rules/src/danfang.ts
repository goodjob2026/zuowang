import { DANFANG_HERBS, DANFANG_RATE, DAN_NUM, DAN_TUNE, FIX2_TUNE, SECT_BOON } from './config.ts';
import { BREW_IDS, type BrewKind, brewKind, brewTier, fangKnown, fangOf, herbsNeed, zhuyaoOf, zhuyaoOwned } from './dan.ts';
import { ITEMS, STORY_YAO_IDS, YAO, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { rollItem } from './mijing.ts';
import { type Player, addItem, removeItem } from './player.ts';
import { type Rng, chance } from './rng.ts';
import { hasBoon } from './sectside.ts';
import { danOutOf, goalOf, zhuStep, zhuWait } from './zhuxian.ts';

export function danfangStock(p: Player): { tier: number; n: number; ids: string[] }[] {
  const by = new Map<number, { n: number; ids: string[] }>();
  for (const [id, n] of Object.entries(p.inv)) {
    const it = ITEMS.get(id);
    if (!it || it.cat !== 'cao' || n <= 0 || STORY_YAO_IDS.has(id)) continue;
    const g = by.get(it.tier) ?? { n: 0, ids: [] };
    g.n += n;
    for (let i = 0; i < n; i++) g.ids.push(id);
    by.set(it.tier, g);
  }
  return [...by.entries()].map(([tier, g]) => ({ tier, n: g.n, ids: g.ids.sort() })).sort((a, b) => a.tier - b.tier);
}
export const danfangRate = (p: Player): number => Math.min(0.95, DANFANG_RATE + (hasBoon(p, 'yao') ? SECT_BOON.yaoLian : 0));

export function brewRate(p: Player, kind: BrewKind): number {
  const base = kind === 'guan' ? DAN_NUM.rateGuan : DAN_NUM.rateDanPill;
  return Math.min(0.95, base + (hasBoon(p, 'yao') ? SECT_BOON.yaoLian : 0));
}

export interface BrewNeed {
  id: string;
  name: string;
  tier: number;
  kind: BrewKind;

  fang: { id: string | null; name: string | null; known: boolean };

  zhuyao: { id: string; name: string; have: number };

  herb: { tier: number; need: number; have: number };
  rate: number;
  ok: boolean;
  lack: string | null;
}
export function brewNeed(p: Player, pillId: string): BrewNeed {
  const kind = brewKind(pillId);
  if (!kind) throw new Error('这样丹药炼不得');
  const it = item(pillId);
  const bt = brewTier(pillId);
  const f = fangOf(pillId);
  const fk = fangKnown(p, pillId);
  const zid = zhuyaoOf(bt);
  const zh = zhuyaoOwned(p, bt).reduce((n, id) => n + (p.inv[id] ?? 0), 0);
  const herb = herbsAtLeast(p, bt).length;
  const lacks: string[] = [];
  if (!fk) lacks.push(`没有「${f ? item(f).name : ''}」`);
  if (zh < 1) lacks.push(`缺一味「${item(zid).name}」`);
  const hn = herbsNeed(pillId);
  if (herb < hn) lacks.push(`${ITEM_TIER[bt]}以上的草药还差 ${hn - herb} 株`);
  return {
    id: pillId,
    name: it.name,
    tier: it.tier,
    kind,
    fang: { id: f, name: f ? item(f).name : null, known: fk },
    zhuyao: { id: zid, name: item(zid).name, have: zh },
    herb: { tier: bt, need: hn, have: herb },
    rate: brewRate(p, kind),
    ok: lacks.length === 0,
    lack: lacks.length ? lacks.join('；') : null,
  };
}

export function herbsAtLeast(p: Player, minTier: number): string[] {
  return danfangStock(p)
    .filter((x) => x.tier >= minTier)
    .flatMap((x) => x.ids);
}
const ITEM_TIER = ['凡品', '灵品', '玄品', '地品', '天品', '仙品'];

export function brewList(p: Player): BrewNeed[] {
  return BREW_IDS.map((id) => brewNeed(p, id)).sort((a, b) => Number(b.fang.known) - Number(a.fang.known) || a.tier - b.tier);
}

function brewPill(p: Player, pillId: string, now: number, rng: Rng): GameEvent[] {
  const n = brewNeed(p, pillId);
  if (!n.fang.known) throw new Error(`没有「${n.fang.name}」，这一炉炼不得`);
  const zhu = zhuyaoOwned(p, brewTier(pillId))[0];
  if (!zhu) throw new Error(`缺一味主药「${n.zhuyao.name}」，秘境里寻去`);
  const herbs = herbsAtLeast(p, n.herb.tier);
  if (herbs.length < n.herb.need) throw new Error(`草药不够，要 ${n.herb.need} 株${ITEM_TIER[n.herb.tier]}以上的`);
  const used = herbs.slice(0, n.herb.need);
  for (const id of used) removeItem(p, id, 1);
  removeItem(p, zhu, 1);
  const ok = chance(rng, n.rate);
  if (!ok) {
    const back = used.slice(0, 1);
    for (const id of back) addItem(p, id, 1);
    return [{ kind: 'danfang', ok: false, tier: n.tier, used, back, zhuyao: zhu, pill: pillId, at: now }];
  }
  addItem(p, pillId, 1);
  return [{ kind: 'danfang', ok: true, tier: n.tier, used, got: pillId, zhuyao: zhu, pill: pillId, at: now }];
}

function zuoOf(tier: number): string | undefined {
  return YAO.find((x) => x.cat === 'dan' && x.effect === 'zuo' && x.tier === tier)?.id;
}

export function danfang(p: Player, req: number | { tier?: number; pill?: string }, now: number, rng: Rng): GameEvent[] {
  if (p.stay) throw new Error('人在秘境里，出来再炼');
  if (p.youli) throw new Error('在外游历，回来再炼');
  const pill = typeof req === 'object' ? req.pill : undefined;
  const tier = typeof req === 'number' ? req : (req.tier ?? Number.NaN);

  {
    const st = zhuStep(p);
    const fx = st && !zhuWait(p) && goalOf(p, st)?.kind === 'event' && (goalOf(p, st) as { event?: string }).event === 'danfang' ? danOutOf(p, st) : null;
    if (fx && !FIX2_TUNE.off) {
      const ids = danfangStock(p).flatMap((x) => x.ids);
      if (ids.length < DANFANG_HERBS) throw new Error(`草药不够，这一炉要 ${DANFANG_HERBS} 株`);
      const used = ids.slice(0, DANFANG_HERBS);
      for (const id of used) removeItem(p, id, 1);
      addItem(p, fx, 1);
      return [{ kind: 'danfang', ok: true, tier: item(used[0] as string).tier, used, got: fx, at: now, story: true }];
    }
  }
  if (pill && !DAN_TUNE.off) {
    return brewPill(p, pill, now, rng);
  }
  const g = danfangStock(p).find((x) => x.tier === tier);
  if (!g || g.n < DANFANG_HERBS) throw new Error(`这一品的草药不够，要 ${DANFANG_HERBS} 株`);
  const used = g.ids.slice(0, DANFANG_HERBS);
  for (const id of used) removeItem(p, id, 1);

  const step = zhuStep(p);
  const fixed = step && !zhuWait(p) && goalOf(p, step)?.kind === 'event' && (goalOf(p, step) as { event?: string }).event === 'danfang' ? danOutOf(p, step) : null;
  if (fixed) {
    addItem(p, fixed, 1);
    return [{ kind: 'danfang', ok: true, tier, used, got: fixed, at: now, story: true }];
  }
  const ok = chance(rng, danfangRate(p));
  if (!ok) {
    const back = used.slice(0, 1);
    for (const id of back) addItem(p, id, 1);
    return [{ kind: 'danfang', ok: false, tier, used, back, at: now }];
  }

  const got = DAN_TUNE.off ? rollItem(p.level, tier, rng, 'dan') : (zuoOf(tier) ?? rollItem(p.level, tier, rng, 'dan'));
  addItem(p, got, 1);
  return [{ kind: 'danfang', ok: true, tier, used, got, at: now }];
}
