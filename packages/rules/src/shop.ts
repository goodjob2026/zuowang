import { BASE_LOOT_TIER, DAN_TUNE, SHOP_BAND_PRICE_BASE, DAN_NUM, SHOP_GATE_PILL_MULT, SHOP_PRICE, sellPriceByTier } from './config.ts';
import { FABAO, GONGFA, type Item, STARTER_GONGFA, STORY_ONLY_GONGFA, STORY_YAO_IDS, YAO, YING_ITEM_IDS, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { shopDailyLimit, shopLeft, shopNote } from './dan.ts';
import { type Player, addItem, realmOf, removeItem } from './player.ts';
import { shimenDiscounted, shimenPrice } from './shimen.ts';

export interface Sku {
  id: string;
  price: number;
}
function priceOf(x: Item): number | null {
  if (x.tier > 1) return null;
  const t = x.tier;
  if (x.cat === 'cao') return SHOP_PRICE.cao[t] as number;
  if (x.cat === 'fu') return SHOP_PRICE.fu[t] as number;
  if (x.cat === 'dan') {
    if (x.effect === 'tupo') return SHOP_PRICE.dan_tupo[t] as number;
    if (x.effect === 'zuo') return SHOP_PRICE.dan_zuo[t] as number;
    return null;
  }
  if (x.cat === 'fabao') return SHOP_PRICE.fabao[t] as number;
  if (x.cat === 'gongfa') return SHOP_PRICE.gongfa[t] as number;
  return null;
}

export const CATALOG: Sku[] = (() => {
  const out: Sku[] = [];
  for (const x of YAO) {
    const p = priceOf(x);
    if (p !== null) out.push({ id: x.id, price: p });
  }
  const seenKind = new Set<string>();
  for (const x of [...FABAO].sort((a, b) => a.tier - b.tier || a.id.localeCompare(b.id))) {
    if (x.tier > 1 || seenKind.has(`${x.kind}:${x.tier}`)) continue;
    seenKind.add(`${x.kind}:${x.tier}`);
    if (seenKind.size > 16) break;
    out.push({ id: x.id, price: priceOf(x) as number });
  }

  for (const tier of [0, 1]) {
    for (const focus of ['zuo', 'dou', 'jie', 'shang', 'yun']) {
      const x = [...GONGFA].filter((g) => g.tier === tier && g.focus === focus && !g.mo && g.id !== STARTER_GONGFA.id && !STORY_ONLY_GONGFA.has(g.id)).sort((a, b) => a.id.localeCompare(b.id))[0];
      if (x) out.push({ id: x.id, price: priceOf(x) as number });
    }
  }
  out.push({ id: 'bracelet_1', price: SHOP_PRICE.bracelet_1 });
  return out;
})();
const CAT_PRICE = new Map(CATALOG.map((s) => [s.id, s.price]));

const BAND_KINDS: [string, string][] = [
  ['cao', 'heal'], ['dan', 'zuo'],
  ['fu', 'dou'], ['fu', 'yun'],
];
const BAND_CACHE = new Map<number, Sku[]>();
export function bandSkus(realm: number): Sku[] {
  const tier = BASE_LOOT_TIER[realm] as number;
  if (tier <= 1) return [];
  const hit = BAND_CACHE.get(tier);
  if (hit) return hit;
  const out: Sku[] = [];
  for (const [cat, eff] of BAND_KINDS) {
    const x = [...YAO].filter((y) => y.cat === cat && y.effect === eff && y.tier === tier).sort((a, b) => a.id.localeCompare(b.id))[0];
    if (x) out.push({ id: x.id, price: Math.round(SHOP_BAND_PRICE_BASE * 2.2 ** tier) });
  }
  BAND_CACHE.set(tier, out);
  return out;
}

export function gateSkus(realm: number): Sku[] {
  if (realm < 3) return [];
  const tier = BASE_LOOT_TIER[realm] as number;
  const of = (t: number) => [...YAO].filter((y) => y.cat === 'dan' && y.effect === 'dujie' && y.tier === t).sort((a, b) => a.id.localeCompare(b.id));

  const picks = [of(tier)[0], of(tier - 1)[0] ?? of(tier + 1)[0]].filter((x): x is Item => !!x);
  return picks.map((x) => ({ id: x.id, price: Math.round(SHOP_BAND_PRICE_BASE * 2.2 ** x.tier * SHOP_GATE_PILL_MULT * (DAN_TUNE.off ? 1 : DAN_NUM.dujieMarkup)) }));
}

export function markedUp(id: string, base: number): number {
  if (DAN_TUNE.off) return base;
  const it = item(id);
  return it.cat === 'dan' && it.effect === 'tupo' ? Math.round(base * DAN_NUM.tupoMarkup) : base;
}
export function catalogFor(p: Player): Sku[] {
  return [...CATALOG.map((s) => ({ id: s.id, price: markedUp(s.id, s.price) })), ...bandSkus(realmOf(p.level)), ...gateSkus(realmOf(p.level))];
}

export function priceFor(p: Player, id: string, base: number): number {
  const k = shimenPrice(p);
  return k < 1 && shimenDiscounted(id) ? Math.max(1, Math.round(base * k)) : base;
}

export function sellPrice(id: string): number {
  const p = CAT_PRICE.get(id);
  if (p !== undefined) return Math.floor(p / 2);
  return sellPriceByTier(item(id).tier);
}
export function buy(p: Player, id: string, qty: number, now: number): GameEvent[] {
  const price = catalogFor(p).find((s) => s.id === id)?.price;
  if (price === undefined) throw new Error('not for sale');
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw new Error('bad qty');
  if (item(id).cat === 'gongfa' && ((p.inv[id] ?? 0) > 0 || qty > 1)) throw new Error('这门功法你已有了，一门学一回就够');

  const left = shopLeft(p, id, now);
  if (left !== null && qty > left) throw new Error(left === 0 ? `「${item(id).name}」今天已经卖尽了，明日五更再来` : `「${item(id).name}」今天只剩 ${left} 粒`);
  const cost = priceFor(p, id, price) * qty;
  if (p.lingshi < cost) throw new Error('noLingshi');
  p.lingshi -= cost;
  addItem(p, id, qty);
  if (shopDailyLimit(id) !== null) shopNote(p, id, qty, now);
  return [{ kind: 'shop_buy', id, qty, cost }];
}

export function braceletInUse(p: Player): string | null {
  for (let t = 5; t >= 0; t--) if ((p.inv[`bracelet_${t}`] ?? 0) > 0) return `bracelet_${t}`;
  return null;
}

const REALM_SHORT = ['练气', '筑基', '金丹', '元婴', '化神', '炼虚', '合体', '大乘', '渡劫'];
export function whereOf(id: string): string {
  const it = item(id);

  if (it.effect === 'fang') return '师门升级所赐、秘境夺宝（守宝的手里最常见）、主线里的几桩事、他人手里夺来';
  if (it.effect === 'zhuyao') return '秘境夺宝、游历偶得、主线里的几桩事';
  if (it.effect === 'guan') return '丹房照方炼成、秘境守宝的手里、他人手里夺来；坊市不卖';
  if (STORY_YAO_IDS.has(id)) return '主线里的一桩事所得，别处没有';
  const parts: string[] = [];
  if (CAT_PRICE.has(id)) parts.push(it.cat === 'dan' && !DAN_TUNE.off && shopDailyLimit(id) !== null ? `坊市有卖，每日限 ${shopDailyLimit(id)} 粒` : '坊市常年有卖');
  else {
    const r = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((x) => [...bandSkus(x), ...gateSkus(x)].some((s) => s.id === id));
    if (r !== undefined) parts.push(`${REALM_SHORT[r]}以后坊市有卖${!DAN_TUNE.off && shopDailyLimit(id) !== null ? `，每日限 ${shopDailyLimit(id)} 粒` : ''}`);
  }
  if (it.cat === 'gongfa' || it.cat === 'fabao') parts.push('秘境夺宝', '游历偶得', '奇遇');
  else if (it.cat === 'special') parts.push('秘境夺宝，极少见');
  else if (it.cat === 'bracelet') parts.push(id === 'bracelet_0' ? '入山时自带' : '秘境夺宝');
  else if (it.cat === 'dan' && (it.effect === 'tupo' || it.effect === 'dujie') && !DAN_TUNE.off) parts.push('丹房照方炼成', '秘境夺宝，不常见', '奇遇');
  else parts.push('秘境夺宝', '奇遇');
  return parts.join('、');
}

export const BUYBACK_MS = 24 * 3600_000;
export function buyback(p: Player, id: string, qty: number, cost: number, ref: number): GameEvent[] {
  if (!Number.isInteger(qty) || qty < 1 || !Number.isFinite(cost) || cost < 0) throw new Error('bad buyback');
  if (p.lingshi < cost) throw new Error('noLingshi');
  p.lingshi -= cost;
  addItem(p, id, qty);
  return [{ kind: 'shop_buyback', id, qty, cost, ref }];
}
export function sell(p: Player, id: string, qty: number): GameEvent[] {
  if (!Number.isInteger(qty) || qty < 1) throw new Error('bad qty');
  if (YING_ITEM_IDS.has(id)) throw new Error('这是结婴要的东西，不能卖');
  if (id === p.gongfa && (p.inv[id] ?? 0) <= qty) throw new Error('正在修炼的功法不能卖');
  if (id === braceletInUse(p) && (p.inv[id] ?? 0) <= qty) throw new Error('正在用的储物袋不能卖');
  if (id === p.benming && (p.inv[id] ?? 0) <= qty) throw new Error('这是你的本命法宝，先解了本命再卖');
  if (!removeItem(p, id, qty)) throw new Error('not enough');
  const gain = sellPrice(id) * qty;
  p.lingshi += gain;
  return [{ kind: 'shop_sell', id, qty, gain }];
}
