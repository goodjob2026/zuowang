import { BASE_LOOT_TIER, MIZANG, TUNE1, TUNE2, LINGSHI_REALM_SCALE, SHIMEN_ALL_GONG, SHIMEN_FINE_MIN, SHIMEN_FINE_MULT, SHIMEN_GONG, SHIMEN_NO_DISCOUNT_EFFECTS, SHIMEN_OLD_START, SHIMEN_UP_FANG, DAN_TUNE, SHIMEN_RANKS, SHIMEN_TASK_RANK, SHIMEN_TUNE, SHIMEN_UP, SHIMEN_YUELI_DAYS } from './config.ts';
import { SHIMEN_TEXT, type ShimenBlock, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { brewNeed } from './danfang.ts';
import { fangOf, guanFangId, guanId, zhuyaoOf, BREW_IDS } from './dan.ts';
import { rollItem } from './mijing.ts';
import { type Player, type RikeId, type Shimen, type ShimenNews, addItem, gateOf, grantXiuweiHours, realmOf } from './player.ts';
import { SeededRng, hashSeed } from './rng.ts';
import { SECT_SIDE } from './sectside.ts';
import { addDays, resetDay } from './time.ts';

export const shimenText = (sect?: string | null): ShimenBlock => SHIMEN_TEXT.sects[sect ?? ''] ?? SHIMEN_TEXT.default;
const NEWS_MAX = 8;
type RankRow = (typeof SHIMEN_RANKS)[number];
const rankRow = (i: number): RankRow => SHIMEN_RANKS[i] as RankRow;

export function shimenRank(p: Player): number {
  const s = p.shimen;
  if (!s || s.sect !== p.sect) return 0;
  const realm = realmOf(p.level);
  let r = 0;
  for (let i = 1; i < SHIMEN_RANKS.length; i++) if (s.gong >= rankRow(i).need && realm >= rankRow(i).realm) r = i;
  return r;
}
export const shimenRankName = (p: Player): string => (p.sect ? (shimenText(p.sect).ranks[shimenRank(p)] ?? '') : '');

export function shimenEnsure(p: Player): Shimen | null {
  if (!p.sect) {
    delete p.shimen;
    return null;
  }
  if (p.shimen && p.shimen.sect === p.sect) return p.shimen;
  const realm = realmOf(p.level);

  const fresh = !!p.zhu && !p.zhu.old;
  const gong = fresh ? 0 : (SHIMEN_OLD_START[Math.min(realm, SHIMEN_OLD_START.length - 1)] as number);
  p.shimen = { sect: p.sect, gong, got: 0, yueli: '', news: [] };
  p.shimen.got = shimenRank(p);
  return p.shimen;
}

export function shimenReset(p: Player): void {
  if (!p.sect) return void delete p.shimen;
  p.shimen = { sect: p.sect, gong: 0, got: 0, yueli: '', news: [] };
}

export function shimenPrice(p: Player): number {
  if (SHIMEN_TUNE.off || !p.sect || !p.shimen) return 1;
  return SHIMEN_TUNE.price ? rankRow(shimenRank(p)).price : 1;
}

export function shimenDiscounted(id: string): boolean {
  try {
    const it = item(id);
    return !(it.cat === 'dan' && (SHIMEN_NO_DISCOUNT_EFFECTS as readonly string[]).includes(it.effect as string));
  } catch {
    return false;
  }
}

export function shimenTaskOk(p: Player, id: RikeId): boolean {
  const need = (SHIMEN_TASK_RANK as Record<string, number>)[id] ?? 0;
  if (!need) return true;
  if (!p.sect || SHIMEN_TUNE.off) return false;
  shimenEnsure(p);
  return shimenRank(p) >= need;
}

const lingshiOf = (p: Player, base: number): number => Math.round(base * (1 + LINGSHI_REALM_SCALE * realmOf(p.level)));
const pushNews = (s: Shimen, n: ShimenNews): void => {
  s.news.push(n);
  if (s.news.length > NEWS_MAX) s.news.splice(0, s.news.length - NEWS_MAX);
};

export function shimenSync(p: Player, now: number): GameEvent[] {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return [];
  const out: GameEvent[] = [];
  const r = shimenRank(p);
  while (s.got < r) {
    s.got += 1;
    const up = SHIMEN_UP[s.got];
    let ls = 0;
    let xw = 0;
    let got: string | undefined;
    if (up) {
      ls = Math.round(lingshiOf(p, up.lingshi) * SHIMEN_TUNE.up);
      p.lingshi += ls;
      if (up.hours && SHIMEN_TUNE.up > 0) {
        const sub: GameEvent[] = [];
        xw = grantXiuweiHours(p, up.hours * SHIMEN_TUNE.up, now, sub);
        out.push(...sub);
      }
      got = rollItem(p.level, BASE_LOOT_TIER[realmOf(p.level)] as number, new SeededRng(hashSeed(`${p.id}:shimen:${s.got}`)), up.item);
      addItem(p, got, 1);
    }

    const fang = DAN_TUNE.off ? undefined : SHIMEN_UP_FANG[s.got];
    const gaveFang = fang && (p.inv[fang] ?? 0) < 1 ? fang : undefined;
    if (gaveFang) addItem(p, gaveFang, 1);
    out.push({ kind: 'shimen_up', rank: s.got, name: shimenText(p.sect).ranks[s.got], lingshi: ls, xiuwei: xw, ...(got ? { item: got } : {}), ...(gaveFang ? { fang: gaveFang } : {}) });
    pushNews(s, { k: 'up', rank: s.got, lingshi: ls, xiuwei: xw, ...(got ? { item: got } : {}), ...(gaveFang ? { fang: gaveFang } : {}), at: now });
  }
  return out;
}

export function shimenGain(p: Player, id: RikeId, lingshi: number, all: boolean, now: number): GameEvent[] {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return [];
  const g = Math.round((SHIMEN_GONG[id] ?? 8) * SHIMEN_TUNE.gong);
  s.gong += g;
  pushNews(s, { k: 'done', id, gong: g, lingshi, at: now });
  return [{ kind: 'shimen_gong', id, gong: g, total: s.gong }, ...shimenSync(p, now)];
}

export function shimenGainFlat(p: Player, gong: number, id: RikeId, now: number): { gong: number; events: GameEvent[] } {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return { gong: 0, events: [] };
  const g = Math.round(gong * SHIMEN_TUNE.gong);
  s.gong += g;
  pushNews(s, { k: 'done', id, gong: g, lingshi: 0, at: now });
  return { gong: g, events: [{ kind: 'shimen_gong', id, gong: g, total: s.gong }, ...shimenSync(p, now)] };
}

export function shimenGainAll(p: Player, now: number): GameEvent[] {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return [];
  s.gong += SHIMEN_ALL_GONG;
  const last = s.news[s.news.length - 1];
  if (last?.k === 'done') {
    last.all = true;
    last.gong += SHIMEN_ALL_GONG;
  }
  return [{ kind: 'shimen_gong', id: 'all', gong: SHIMEN_ALL_GONG, total: s.gong }, ...shimenSync(p, now)];
}

export function shimenFine(p: Player, delta: number, now: number, ev: GameEvent[]): void {
  if (!p.sect || SHIMEN_TUNE.off) return;
  const side = SECT_SIDE[p.sect];
  const bad = (side === 'zheng' && delta <= -SHIMEN_FINE_MIN) || (side === 'mo' && delta >= SHIMEN_FINE_MIN);
  if (!bad) return;
  const s = shimenEnsure(p);
  if (!s || s.gong <= 0) return;
  const cut = Math.min(s.gong, Math.abs(delta) * SHIMEN_FINE_MULT);
  const before = shimenRank(p);
  s.gong -= cut;
  const after = shimenRank(p);

  pushNews(s, { k: 'fine', gong: cut, at: now, ...(after < before ? { from: before, to: after } : {}) });
  ev.push({ kind: 'shimen_fine', gong: cut, total: s.gong, ...(after < before ? { from: before, to: after, fromName: shimenText(p.sect).ranks[before], toName: shimenText(p.sect).ranks[after] } : {}) });
}

export function yueliLeftDays(p: Player, now: number): number {
  const s = p.shimen;
  if (!s?.yueli) return 0;
  const today = resetDay(now);
  for (let n = 0; n <= SHIMEN_YUELI_DAYS; n++) if (addDays(s.yueli, SHIMEN_YUELI_DAYS) <= addDays(today, n)) return n;
  return SHIMEN_YUELI_DAYS;
}

export function yueliBlock(p: Player, now: number): string | null {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return '还没有师门';
  if (shimenRank(p) < 1) return '门里还没给你月例，先在任务堂攒些功劳';
  const left = yueliLeftDays(p, now);
  if (left > 0) return `月例已领过，${left} 天后再来`;
  return null;
}

export function yueliZhuyaoN(p: Player): number {
  if (TUNE1.off || !TUNE1.yueliZhuyao) return 0;
  const x = rankRow(shimenRank(p));
  if (TUNE2.off || TUNE2.zhuyao === 'old') return x.zhuyao;
  if (TUNE2.zhuyao === 'stuck') return 0;

  const n = (p.shimen?.yn ?? 0) + 1;
  if (x.zhuyao >= 2) return 1;
  return x.zhuyao >= 1 && n % 2 === 1 ? 1 : 0;
}

export function yueliOf(p: Player): { lingshi: number; hours: number; zhuyao: string[] } {
  const x = rankRow(shimenRank(p));
  const n = yueliZhuyaoN(p);
  const id = zhuyaoOf(BASE_LOOT_TIER[realmOf(p.level)] as number);
  return { lingshi: Math.round(lingshiOf(p, x.yueli) * SHIMEN_TUNE.yueli), hours: x.hours * SHIMEN_TUNE.yueli, zhuyao: Array.from({ length: n }, () => id) };
}
export function yueliClaim(p: Player, now: number): GameEvent[] {
  const why = yueliBlock(p, now);
  if (why) throw new Error(why);
  const s = p.shimen as Shimen;
  const y = yueliOf(p);
  p.lingshi += y.lingshi;
  let xw = 0;
  const sub: GameEvent[] = [];
  if (y.hours) xw = grantXiuweiHours(p, y.hours, now, sub);
  s.yueli = resetDay(now);
  s.yn = (s.yn ?? 0) + 1;
  for (const id of y.zhuyao) addItem(p, id, 1);
  return [{ kind: 'shimen_yueli', lingshi: y.lingshi, xiuwei: xw, rank: shimenRank(p), ...(y.zhuyao.length ? { zhuyao: y.zhuyao } : {}) }, ...sub];
}

export function zhuyaoGiftState(p: Player, now: number): { no: string | null; waitDays: number; stuck: boolean; what: 'zhuyao' | 'cao' | null; cao?: number } {
  const off = (no: string) => ({ no, waitDays: 0, stuck: false, what: null });
  if (SHIMEN_TUNE.off || TUNE1.off || !TUNE1.yueliZhuyao || TUNE2.off || TUNE2.zhuyao !== 'stuck') return off('师门不赐主药');
  const s = shimenEnsure(p);
  if (!s) return off('还没有师门');
  if (shimenRank(p) < TUNE2_RANK) return off(`要晋到「${shimenText(p.sect).ranks[TUNE2_RANK]}」，门里才肯赐药`);
  const gate = gateOf(p.level);
  const gid = gate >= 0 ? guanId(gate) : null;
  if (!gid || !p.gateFullSince) return off('眼下没有卡在关口上');
  if ((p.inv[gid] ?? 0) > 0) return off('关口丹已在手');
  const n = brewNeed(p, gid);
  const what: 'zhuyao' | 'cao' | null = n.zhuyao.have < 1 ? 'zhuyao' : n.fang.known && n.herb.have < n.herb.need ? 'cao' : null;
  if (!what) return off('行囊里的料不缺主药');
  const days = what === 'zhuyao' ? TUNE2.stuckDays : TUNE2.herbDays;
  const since = (now - p.gateFullSince) / 86_400_000;
  const cao = what === 'cao' ? n.herb.need - n.herb.have : undefined;
  if (since < days) {
    const w = Math.ceil(days - since);
    return { no: `修为圆满、缺${what === 'zhuyao' ? '主药' : '草药'}，再候 ${w} 日，门里便赐下`, waitDays: w, stuck: true, what, ...(cao ? { cao } : {}) };
  }
  if (s.zy) {
    const left = leftDays(s.zy, TUNE2.giftDays, resetDay(now));
    if (left > 0) return { no: `上回赐下才没几日，${left} 日后再来`, waitDays: left, stuck: true, what, ...(cao ? { cao } : {}) };
  }
  return { no: null, waitDays: 0, stuck: true, what, ...(cao ? { cao } : {}) };
}
const TUNE2_RANK = 2;
function leftDays(from: string, gap: number, today: string): number {
  for (let n = 0; n <= gap; n++) if (addDays(from, gap) <= addDays(today, n)) return n;
  return gap;
}
export function zhuyaoGiftClaim(p: Player, now: number): GameEvent[] {
  const st = zhuyaoGiftState(p, now);
  if (st.no) throw new Error(st.no);
  const tier = BASE_LOOT_TIER[realmOf(p.level)] as number;
  const ids: string[] = [];
  if (st.what === 'zhuyao') ids.push(zhuyaoOf(tier));
  else {
    const gid = guanId(gateOf(p.level)) as string;
    const need = brewNeed(p, gid);
    const rng = new SeededRng(hashSeed(`${p.id}:zy:${now}`));
    for (let k = 0; k < (st.cao ?? 1); k++) ids.push(rollItem(p.level, need.herb.tier, rng, 'cao'));
  }
  for (const id of ids) addItem(p, id, 1);
  (p.shimen as Shimen).zy = resetDay(now);
  return [{ kind: 'shimen_zhuyao', what: st.what, ids }];
}

export function shimenNewsAck(p: Player, n: number): void {
  if (!p.shimen) return;
  p.shimen.news.splice(0, Math.max(0, Math.min(Math.floor(n) || 0, p.shimen.news.length)));
}

const REALM_SHORT = ['练气', '筑基', '金丹'];

export function shimenView(p: Player, now: number) {
  const s = shimenEnsure(p);
  if (!s) return null;
  const t = shimenText(p.sect);
  const r = shimenRank(p);
  const realm = realmOf(p.level);
  const nx = r + 1 < SHIMEN_RANKS.length ? rankRow(r + 1) : null;
  const y = yueliOf(p);
  return {
    sect: p.sect,
    rank: r,
    name: t.ranks[r],
    ranks: SHIMEN_RANKS.map((x, i) => {
      const up = SHIMEN_UP[i];
      return { i, name: t.ranks[i], need: x.need, price: x.price, yueli: lingshiOf(p, x.yueli), hours: x.hours, zhuyao: TUNE1.off || !TUNE1.yueliZhuyao || (!TUNE2.off && TUNE2.zhuyao === 'stuck') ? 0 : !TUNE2.off && TUNE2.zhuyao === 'sparse' ? Math.min(1, x.zhuyao) : x.zhuyao, every: !TUNE2.off && TUNE2.zhuyao === 'sparse' && x.zhuyao === 1 ? 2 : 1, realm: x.realm, realmName: REALM_SHORT[x.realm] ?? '', up: up ? { lingshi: lingshiOf(p, up.lingshi), hours: up.hours, item: up.item, ...(!DAN_TUNE.off && SHIMEN_UP_FANG[i] ? { fang: SHIMEN_UP_FANG[i] } : {}) } : null };
    }),
    gong: s.gong,

    next: nx ? { name: t.ranks[r + 1], need: nx.need, left: Math.max(0, nx.need - s.gong), realmLack: realm < nx.realm && s.gong >= nx.need ? (REALM_SHORT[nx.realm] ?? '') : null, price: nx.price } : null,
    from: rankRow(r).need,
    price: shimenPrice(p),
    gift: (() => { const g = zhuyaoGiftState(p, now); return TUNE2.off || TUNE2.zhuyao !== 'stuck' || TUNE1.off || !TUNE1.yueliZhuyao ? null : { rank: TUNE2_RANK, rankName: t.ranks[TUNE2_RANK] ?? '', no: g.no, stuck: g.stuck, waitDays: g.waitDays, what: g.what, days: TUNE2.stuckDays, herbDays: TUNE2.herbDays }; })(),
    yueli: { lingshi: y.lingshi, hours: y.hours, zhuyao: y.zhuyao.length ? { id: y.zhuyao[0], n: y.zhuyao.length } : null, no: yueliBlock(p, now), left: yueliLeftDays(p, now), days: SHIMEN_YUELI_DAYS },
    news: s.news,

    lines: Object.fromEntries(Object.entries(t.tasks).map(([k, v]) => [k, v.done])),
    ups: t.up,
  };
}

export function mizangFangs(p: Player): string[] {
  const realm = realmOf(p.level);
  const tier = (BASE_LOOT_TIER[realm] as number) + 1;
  const out: string[] = [];
  for (const pill of BREW_IDS) {
    const f = fangOf(pill);
    if (!f || (p.inv[f] ?? 0) > 0 || out.includes(f)) continue;
    const g = guanId(realm) === pill;
    const guanFang = guanFangId(realm);
    const ok = g || (f !== guanFang && !pill.startsWith('dan_guan_') && item(pill).tier <= tier);
    if (ok) out.push(f);
  }
  return out;
}
export function mizangPrice(p: Player): number {
  return MIZANG.price[Math.min(realmOf(p.level), MIZANG.price.length - 1)] as number;
}

export function mizangLeftDays(p: Player, now: number): number {
  const z = p.shimen?.zang;
  if (!z) return 0;
  const today = resetDay(now);
  for (let n = 0; n <= MIZANG.days; n++) if (addDays(z, MIZANG.days) <= addDays(today, n)) return n;
  return MIZANG.days;
}

export function mizangBlock(p: Player, now: number): string | null {
  if (TUNE1.off || !TUNE1.mizang) return '本门秘藏还没有开';
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return '还没有师门';
  if (shimenRank(p) < MIZANG.rank) return `本门秘藏要晋到「${shimenText(p.sect).ranks[MIZANG.rank]}」才开`;
  const left = mizangLeftDays(p, now);
  if (left > 0) return `这一回已换过，${left} 天后再来`;
  return null;
}

export function mizangBuy(p: Player, what: string, now: number): GameEvent[] {
  const why = mizangBlock(p, now);
  if (why) throw new Error(why);
  const price = mizangPrice(p);
  if (p.lingshi < price) throw new Error('noLingshi');
  let got: string;
  if (what === 'zhuyao') got = zhuyaoOf(BASE_LOOT_TIER[realmOf(p.level)] as number);
  else if (mizangFangs(p).includes(what)) got = what;
  else throw new Error('秘藏里没有这一样');
  p.lingshi -= price;
  addItem(p, got, 1);
  (p.shimen as Shimen).zang = resetDay(now);
  return [{ kind: 'shimen_mizang', id: got, price }];
}
export function mizangView(p: Player, now: number) {
  if (TUNE1.off || !TUNE1.mizang || !p.sect) return null;
  const s = shimenEnsure(p);
  if (!s) return null;
  const no = mizangBlock(p, now);
  return { no, price: mizangPrice(p), days: MIZANG.days, left: mizangLeftDays(p, now), zhuyao: zhuyaoOf(BASE_LOOT_TIER[realmOf(p.level)] as number), fangs: mizangFangs(p).slice(0, 6), rankName: shimenText(p.sect).ranks[MIZANG.rank] };
}
