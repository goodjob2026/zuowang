import { RIKE_FALLBACK, BASE_LOOT_TIER, DANFANG_HERBS, LINGSHI_REALM_SCALE, RIKE_BONUS_HOURS, RIKE_COUNT, RIKE_LINGSHI, RIKE_POOL, RIKE_POOL_SECT, RIKE_SHOP_MIN, RIKE_SIT_MS } from './config.ts';
import { danfangStock } from './danfang.ts';
import { catalogFor, priceFor } from './shop.ts';
import { shopLeft } from './dan.ts';
import { shimenEnsure, shimenGain, shimenGainAll, shimenSync, shimenTaskOk, shimenText } from './shimen.ts';
import { hasFeature, rikeBankAdd, rikeBankOn } from './zhuxian.ts';
import { FIX4_TUNE, FIX6B_TUNE, need, ZHONG_RIKE_PCT, ZHONG_RIKE_PCT_V3 } from './config.ts';
import { type Item, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { type Player, type RikeId, type RikeTask, addItem, grantXiuweiEx, realmOf, statusAt, zhongGrant, zhongOn } from './player.ts';
import { resetDay } from './time.ts';
import { rollItem } from './mijing.ts';
import { SeededRng, hashSeed, pickWeighted } from './rng.ts';
import { matesActive } from './tongmen.ts';
import type { MeetWorld } from './youli.ts';

export const RIKE_NAME: Record<RikeId, string> = {
  collect: '收一次灵气',
  sit6: '打坐满三个时辰',
  mijing: '进秘境走一趟（到点出来才算）',
  qiyu: '了结一桩奇遇',
  shop: '去坊市买一件东西',
  dan: '吃一粒丹药或草药（打坐用的）',
  youli: '出门游历一趟（回来才算）',
  caiqi: '点人采气，行一周天',
  danfang: '丹房开一炉丹',
  gift: '送人一件丹药、草药或符箓',
  tongmen: '同门走动：切磋、指点，或送同门一件东西',
};

export function rikeLine(p: Pick<Player, 'sect'>, id: RikeId): string {
  return p.sect ? shimenText(p.sect).tasks[id]?.say ?? RIKE_NAME[id] : RIKE_NAME[id];
}

const poolOf = (p: Player) => (p.sect ? [...RIKE_POOL, ...RIKE_POOL_SECT] : [...RIKE_POOL]);

const isZuo = (x: Item) => (x.cat === 'dan' || x.cat === 'cao') && x.effect === 'zuo';
export function ownsZuo(p: Player): boolean {
  return Object.entries(p.inv).some(([id, n]) => n > 0 && isZuo(item(id)));
}

function canBuyZuo(p: Player, now: number): boolean {
  if (!hasFeature(p, 'shop')) return false;
  return catalogFor(p).some((s) => {
    const it = item(s.id);
    return it.cat === 'dan' && it.effect === 'zuo' && priceFor(p, s.id, s.price) <= p.lingshi && (shopLeft(p, s.id, now) ?? 1) > 0;
  });
}

export function zuoShopOffer(p: Player, now: number): { id: string; name: string; price: number } | null {
  if (!hasFeature(p, 'shop')) return null;
  const offers = catalogFor(p)
    .filter((s) => item(s.id).cat === 'dan' && item(s.id).effect === 'zuo' && (shopLeft(p, s.id, now) ?? 1) > 0)
    .map((s) => ({ id: s.id, name: item(s.id).name, price: priceFor(p, s.id, s.price) }))
    .sort((a, b) => a.price - b.price);
  return offers[0] ?? null;
}

export function rikeLingshi(p: Player): number {
  return Math.round(RIKE_LINGSHI * (1 + LINGSHI_REALM_SCALE * realmOf(p.level)));
}

function canRoll(p: Player, id: RikeId, now: number, w?: MeetWorld): boolean {

  if (id === 'tongmen') return !!w && hasFeature(p, 'sect') && shimenTaskOk(p, id) && matesActive(w.players.values(), p, now) > 0;
  const dying = statusAt(p, now) === 'dying';
  if (id === 'danfang') return !dying && hasFeature(p, 'danfang') && shimenTaskOk(p, id) && danfangStock(p).some((x) => x.n >= DANFANG_HERBS);
  if (id === 'gift') return hasFeature(p, 'daoyou') && shimenTaskOk(p, id) && p.giftDay !== resetDay(now) && Object.entries(p.inv).some(([k, n]) => n > 0 && ['dan', 'cao', 'fu'].includes(item(k).cat));
  if (id === 'qiyu') return p.qiyu.length > 0 && hasFeature(p, 'qiyu');
  if (id === 'dan') return ownsZuo(p) || (FIX6B_TUNE.danBuy && canBuyZuo(p, now));
  if (id === 'shop') return p.lingshi >= RIKE_SHOP_MIN && hasFeature(p, 'shop');

  const full = realmOf(p.level) >= 0 && p.level % 4 === 3 && p.xiuwei >= need(p.level);
  if (id === 'collect' || id === 'sit6') return !dying && !full && hasFeature(p, 'dantian');
  if (id === 'mijing') return !dying && hasFeature(p, 'mijing');
  if (id === 'youli') return !dying && hasFeature(p, 'youli');
  return true;
}

function fallbackPool(p: Player, have: Set<string>, now: number): RikeId[] {
  if (statusAt(p, now) === 'dying') return [];
  return (RIKE_FALLBACK as readonly RikeId[]).filter((id) => !have.has(id));
}

export function rollRike(p: Player, day: string, now: number, w?: MeetWorld): void {
  const rng = new SeededRng(hashSeed(`${p.id}:rike:${day}`));
  let pool = poolOf(p).filter((x) => canRoll(p, x.id as RikeId, now, w));
  const tasks: RikeTask[] = [];
  while (tasks.length < RIKE_COUNT && pool.length) {
    const x = pickWeighted(rng, pool, (y) => y.w);
    tasks.push({ id: x.id as RikeId, done: false, prog: 0 });

    const twin = x.id === 'sit6' ? 'collect' : x.id === 'collect' ? 'sit6' : null;
    pool = pool.filter((y) => y.id !== x.id && y.id !== twin);
  }
  p.rike = { day, tasks, bonus: false };
}

export function rikeTopUp(p: Player, now: number, w?: MeetWorld): number {
  if (!p.rike || p.rike.bonus || !hasFeature(p, 'rike')) return 0;
  let add = RIKE_COUNT - p.rike.tasks.length;
  if (add <= 0) return 0;
  const have = new Set(p.rike.tasks.map((t) => t.id));
  if (have.has('sit6')) have.add('collect');
  if (have.has('collect')) have.add('sit6');
  const rng = new SeededRng(hashSeed(`${p.id}:rike:${p.rike.day}:topup`));
  let pool = poolOf(p).filter((x) => !have.has(x.id) && canRoll(p, x.id as RikeId, now, w));
  let n = 0;
  while (add > 0 && pool.length) {
    const x = pickWeighted(rng, pool, (y) => y.w);
    p.rike.tasks.push({ id: x.id as RikeId, done: false, prog: 0 });
    const twin = x.id === 'sit6' ? 'collect' : x.id === 'collect' ? 'sit6' : null;
    pool = pool.filter((y) => y.id !== x.id && y.id !== twin);
    add--;
    n++;
  }
  for (const id of fallbackPool(p, new Set(p.rike.tasks.map((t) => t.id)), now)) {
    if (add <= 0) break;
    p.rike.tasks.push({ id, done: false, prog: 0 });
    add--;
    n++;
  }

  return n;
}

export function rikeEnsure(p: Player, want: number, now: number): number {
  const open = p.rike.tasks.filter((t) => !t.done).length;
  let add = want - open;
  if (add <= 0) return 0;
  const have = new Set(p.rike.tasks.map((t) => t.id));
  if (have.has('sit6')) have.add('collect');
  if (have.has('collect')) have.add('sit6');
  const rng = new SeededRng(hashSeed(`${p.id}:rike:${p.rike.day}:extra:${p.rike.tasks.length}`));
  const openIds = new Set(p.rike.tasks.filter((t) => !t.done).map((t) => t.id));
  let pool = poolOf(p).filter((x) => !have.has(x.id) && canRoll(p, x.id as RikeId, now));
  let n = 0;
  const take = (): boolean => {
    if (!pool.length) return false;
    const x = pickWeighted(rng, pool, (y) => y.w);
    p.rike.tasks.push({ id: x.id as RikeId, done: false, prog: 0 });
    openIds.add(x.id);
    const twin = x.id === 'sit6' ? 'collect' : x.id === 'collect' ? 'sit6' : null;
    pool = pool.filter((y) => y.id !== x.id && y.id !== twin);
    add--;
    n++;
    return true;
  };
  while (add > 0 && take());
  for (const id of fallbackPool(p, new Set(p.rike.tasks.map((t) => t.id)), now)) {
    if (add <= 0) break;
    p.rike.tasks.push({ id, done: false, prog: 0 });
    add--;
    n++;
  }

  return n;
}

function bonusItem(p: Player, rng: SeededRng): string {
  const tier = BASE_LOOT_TIER[realmOf(p.level)] as number;
  return rollItem(p.level, tier, rng, rng.nextFloat() < 0.7 ? 'cao' : 'fu');
}

export function rikeSwap(p: Player, now: number): GameEvent[] {
  const out: GameEvent[] = [];
  if (!p.rike?.tasks.length) return out;
  for (const t of p.rike.tasks) {
    if (t.done || t.id === 'tongmen' || canRoll(p, t.id, now)) continue;
    const have = new Set(p.rike.tasks.map((x) => x.id));
    if (have.has('sit6')) have.add('collect');
    if (have.has('collect')) have.add('sit6');
    const pool = poolOf(p).filter((x) => !have.has(x.id) && canRoll(p, x.id as RikeId, now));
    if (!pool.length) continue;
    const pick = pickWeighted(new SeededRng(hashSeed(`${p.id}:rike:${p.rike.day}:swap:${t.id}`)), pool, (y) => y.w);
    const from = t.id;
    t.id = pick.id as RikeId;
    t.prog = 0;
    out.push({ kind: 'rike_swap', from, to: t.id, fromName: rikeLine(p, from), toName: rikeLine(p, t.id) });
  }
  return out;
}

function markNewsXw(p: Player, xw: 'on' | 'full' | undefined): void {
  const last = p.shimen?.news[p.shimen.news.length - 1];
  if (!xw || last?.k !== 'done' || last.xw === 'on') return;
  last.xw = xw;
}

export function rikeTrack(p: Player, ev: GameEvent[], now: number): GameEvent[] {
  const out: GameEvent[] = [];
  if (p.sect) {
    shimenEnsure(p);
    out.push(...shimenSync(p, now));
  }
  if (!p.rike?.tasks.length) return out;
  if (!hasFeature(p, 'rike')) return out;

  for (const t of p.rike.tasks) {
    if (t.done) continue;
    let hit = false;
    for (const e of ev) {
      if (t.id === 'collect') hit ||= e.kind === 'collect' && (e.gain as number) > 0;
      else if (t.id === 'sit6') {
        if (e.kind === 'collect') t.prog += e.sitMs as number;
        hit ||= t.prog >= RIKE_SIT_MS;
      } else if (t.id === 'mijing') hit ||= e.kind === 'mijing_result' && !e.left;
      else if (t.id === 'qiyu') hit ||= e.kind === 'qiyu_result';
      else if (t.id === 'shop') hit ||= e.kind === 'shop_buy';
      else if (t.id === 'dan') hit ||= e.kind === 'buff';
      else if (t.id === 'youli') hit ||= e.kind === 'youli_back';
      else if (t.id === 'danfang') hit ||= e.kind === 'danfang';
      else if (t.id === 'gift') hit ||= e.kind === 'gift_sent';
      else if (t.id === 'caiqi') hit ||= e.kind === 'caiqi';
      else if (t.id === 'tongmen') hit ||= e.kind === 'tongmen_qiecuo' || e.kind === 'tongmen_zhidian' || e.kind === 'tongmen_gift';
    }
    if (!hit) continue;
    t.done = true;
    const ls = rikeLingshi(p);
    p.lingshi += ls;

    const zpct = FIX4_TUNE.step ? ZHONG_RIKE_PCT : ZHONG_RIKE_PCT_V3;
    const zwant = zhongOn(p) ? Math.floor(zpct * need(p.level)) : 0;
    const zg = zhongGrant(p, zpct, now, out);

    const zb = zwant > zg && rikeBankOn(p) ? rikeBankAdd(p, zwant - zg) : { banked: 0, capped: false };
    out.push({ kind: 'rike_done', id: t.id, lingshi: ls, ...(zg > 0 ? { zhong: zg } : {}), ...(zb.banked > 0 ? { zhongBanked: zb.banked } : {}), ...(zb.capped ? { zhongCapped: true } : {}) });
    if (p.sect) out.push(...shimenGain(p, t.id, ls, false, now));
    if (p.sect) markNewsXw(p, zb.banked > 0 ? 'on' : zb.capped ? 'full' : undefined);
  }
  if (!p.rike.bonus && p.rike.tasks.every((t) => t.done)) {
    p.rike.bonus = true;
    const sub: GameEvent[] = [];
    const lv0 = p.level;
    const r = grantXiuweiEx(p, RIKE_BONUS_HOURS, now, sub);
    const xiuwei = p.level !== lv0 ? r.gain : r.got;
    const bk = r.lost > 0 && rikeBankOn(p) ? rikeBankAdd(p, r.lost) : { banked: 0, capped: false };
    const got = bonusItem(p, new SeededRng(hashSeed(`${p.id}:rike:${p.rike.day}:bonus`)));
    addItem(p, got, 1);
    out.push({ kind: 'rike_all', xiuwei, got, ...(bk.banked > 0 ? { banked: bk.banked } : {}), ...(bk.capped ? { capped: true } : {}) }, ...sub);
    if (p.sect) {
      out.push(...shimenGainAll(p, now));
      markNewsXw(p, bk.banked > 0 ? 'on' : bk.capped ? 'full' : undefined);
    }
  }
  out.push(...rikeSwap(p, now));
  return out;
}
