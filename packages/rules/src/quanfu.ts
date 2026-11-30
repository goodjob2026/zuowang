import { BASE_LOOT_TIER, DAY, FIX6B_TUNE, HOUR, QUANFU, QUANFU_TUNE, SHIMEN_TUNE, TUNE1, realmPower } from './config.ts';
import { duelWinProb, powerOf } from './combat.ts';
import { QUANFU_TEXT, type QuanfuPlace, item } from './content.ts';
import { zhuyaoOf } from './dan.ts';
import type { GameEvent, Rumor } from './events.ts';
import { fangDrop, rollItem } from './mijing.ts';
import { type Player, addItem, bank, realmOf, statusAt } from './player.ts';
import { SeededRng, hashSeed } from './rng.ts';
import { sectById } from './sect.ts';
import { shimenEnsure, shimenSync } from './shimen.ts';
import { feudEdge, feudNote, mateMayHarm, mateOf, rivalEdge, tongmenSpare } from './tongmen.ts';
import { addDays, atJst, dayKey, resetDay } from './time.ts';
import { hasFeature } from './zhuxian.ts';

export type QfStance = 'qiang' | 'you' | 'shou';
export type QfMove = 'chong' | 'xi' | 'xu';
export const QF_STANCES: readonly QfStance[] = ['qiang', 'you', 'shou'];
export const QF_MOVES: readonly QfMove[] = ['chong', 'xi', 'xu'];

export interface QfFighter {
  pid: string;
  name: string;
  sect?: string;
  bot?: boolean;
  acts: number;

  dmg: number;

  hit: number;
  lastAt: number;

  shou: boolean;
  duo: number;
  robbed: number;
  stolen: number;
  lost: number;
}
export interface QfResult {
  kind: 'fight' | 'claim';
  at: number;
  acts: number;
  credit: number;
  rank: number;
  of: number;
  items: string[];
  gong: number;

  paid: boolean;
  sectTop: boolean;
  stole: number;
  lost: number;

  cai?: number;
  lingshi?: number;
}
export interface QfSectScore {
  sect: string;
  name: string;
  score: number;
  in: number;
  of: number;
}
export interface QfEvent {
  id: string;
  start: number;
  end: number;
  place: string;
  seed: number;
  fighters: Record<string, QfFighter>;

  hit: number;
  status: 'open' | 'done';
  endedAt?: number;
  by?: 'players' | 'helpers';
  killer?: string;
  killerName?: string;

  top3?: { name: string; dmg: number; bot?: boolean; sect?: string }[];

  hpMax?: number;
  helperDmg?: number;
  results: Record<string, QfResult>;
  sects: QfSectScore[];
}
export interface QfState {
  events: QfEvent[];

  since: number;
}

export interface QfWorld {
  seed: number;
  players: Map<string, Player>;
  rumors: Rumor[];
  quanfu?: QfState;
}
type Emit = (id: string, ev: GameEvent[], at: number) => void;

const OPEN_MS = QUANFU.openHours * HOUR;
const GAP_MS = QUANFU.gapMin * 60_000;
export const isBotId = (id: string): boolean => /^(p_)?bot/.test(id);

export function qfState(w: QfWorld, now: number): QfState {
  if (!w.quanfu) w.quanfu = { events: [], since: now };
  return w.quanfu;
}
export const placeOf = (id: string): QuanfuPlace => QUANFU_TEXT.places.find((x) => x.id === id) ?? (QUANFU_TEXT.places[0] as QuanfuPlace);

export function placeAt(w: Pick<QfWorld, 'seed'>, start: number): QuanfuPlace {
  const day = Math.floor(atJst(dayKey(start), 12) / DAY);
  const n = day * QUANFU.hours.length + Math.max(0, QUANFU.hours.findIndex((h) => atJst(dayKey(start), h) === start));
  return QUANFU_TEXT.places[(n + (w.seed % 3)) % QUANFU_TEXT.places.length] as QuanfuPlace;
}

function slotsUpTo(now: number): number[] {
  const out: number[] = [];
  const d0 = dayKey(now);
  for (let k = -3; k <= 0; k++) for (const h of QUANFU.hours) {
    const t = atJst(addDays(d0, k), h);
    if (t <= now) out.push(t);
  }
  return out.sort((a, b) => a - b);
}

export function nextSlot(now: number): number {
  const d0 = dayKey(now);
  for (let k = 0; k <= 2; k++) for (const h of QUANFU.hours) {
    const t = atJst(addDays(d0, k), h);
    if (t > now) return t;
  }
  return atJst(addDays(d0, 3), QUANFU.hours[0] as number);
}
export const slotName = (start: number): string => (new Date(start + 9 * HOUR).getUTCHours() < 15 ? '午时' : '戌时');

function newEvent(w: QfWorld, start: number, end: number): QfEvent {
  return { id: `qf:${start}`, start, end, place: placeAt(w, start).id, seed: hashSeed(`${w.seed}:qf:${start}`), fighters: {}, hit: 0, status: 'open', results: {}, sects: [] };
}

export function qfFighters(ev: QfEvent): QfFighter[] {
  return Object.values(ev.fighters).filter((f) => f.acts > 0);
}

export function qfHp(ev: QfEvent, now: number): { n: number; max: number; helper: number; hit: number; left: number; pct: number } {
  const n = qfFighters(ev).length;
  const kill = FIX6B_TUNE.quanfuKill;
  const max = ev.hpMax ?? (kill ? FIX6B_TUNE.quanfuHpBase + FIX6B_TUNE.quanfuHpPer * n : QUANFU.hpBase + QUANFU.hpPer * n);
  const t = Math.min(now, ev.endedAt ?? ev.end);

  const helper = ev.helperDmg ?? (kill ? 0 : Math.floor(QUANFU.helperShare * max * Math.max(0, Math.min(1, (t - ev.start) / (ev.end - ev.start)))));
  const left = Math.max(0, max - ev.hit - helper);
  return { n, max, helper, hit: ev.hit, left, pct: max > 0 ? left / max : 0 };
}
const moveRaw = (ev: QfEvent, i: number): QfMove => QF_MOVES[hashSeed(`${ev.seed}:mv:${i}`) % QF_MOVES.length] as QfMove;

export function qfMove(ev: QfEvent, now: number): { move: QfMove; idx: number; until: number; name: string; hint: string } {
  const seg = QUANFU.moveMin * 60_000;
  const idx = Math.max(0, Math.floor((Math.min(now, ev.end - 1) - ev.start) / seg));
  let m = moveRaw(ev, 0);
  for (let i = 1; i <= idx; i++) {
    const r = moveRaw(ev, i);
    m = r === m ? (QF_MOVES[(QF_MOVES.indexOf(r) + 1) % QF_MOVES.length] as QfMove) : r;
  }
  const t = QUANFU_TEXT.moves[m];
  return { move: m, idx, until: Math.min(ev.end, ev.start + (idx + 1) * seg), name: t.name, hint: t.hint };
}

export const qfMult = (stance: QfStance, move: QfMove): number => (QUANFU.stance[stance] as number) * (QUANFU.counter[stance]?.[move] ?? 1);

export function qfCurrent(w: QfWorld, now: number): QfEvent | null {
  const xs = (w.quanfu?.events ?? []).filter((e) => e.status === 'open' && e.start <= now && now < e.end);
  return xs.sort((a, b) => b.start - a.start)[0] ?? null;
}

export function qfLastDone(w: QfWorld): QfEvent | null {
  return [...(w.quanfu?.events ?? [])].filter((e) => e.status === 'done').sort((a, b) => b.start - a.start)[0] ?? null;
}

export function qfEligible(p: Player): boolean {
  return !QUANFU_TUNE.off && !p.npc && !p.needRebirth && realmOf(p.level) >= QUANFU.minRealm && hasFeature(p, 'mijing');
}
export function qfBlock(w: QfWorld, p: Player, now: number): string | null {
  if (QUANFU_TUNE.off) return '眼下没有全服秘境';
  if (p.needRebirth) return '尚未转世';
  if (p.npc) return '山中人物不入内';
  if (realmOf(p.level) < QUANFU.minRealm || !hasFeature(p, 'mijing')) return '境界未到，筑基之后才能入内';
  if (statusAt(p, now) === 'dying') return '伤势垂危，此时去不得';
  return null;
}

function qfGong(p: Player, gong: number, now: number): { gong: number; events: GameEvent[] } {
  const s = shimenEnsure(p);
  if (!s || SHIMEN_TUNE.off) return { gong: 0, events: [] };
  const g = Math.round(gong * SHIMEN_TUNE.gong);
  s.gong += g;
  return { gong: g, events: [{ kind: 'shimen_gong', id: 'quanfu', gong: g, total: s.gong }, ...shimenSync(p, now)] };
}

const fighterOf = (ev: QfEvent, p: Player): QfFighter => (ev.fighters[p.id] ??= { pid: p.id, name: p.daohao, sect: p.sect, bot: isBotId(p.id) || undefined, acts: 0, dmg: 0, hit: 0, lastAt: 0, shou: false, duo: 0, robbed: 0, stolen: 0, lost: 0 });

export function qfMates(w: QfWorld, ev: QfEvent, p: Player): number {
  let n = 0;
  for (const f of qfFighters(ev)) {
    if (f.pid === p.id) continue;
    const o = w.players.get(f.pid);
    if (o && mateOf(p, o)) n++;
  }
  return Math.min(QUANFU.mateMax, n);
}

export function qfPowerFactor(p: Player, now: number): number {
  const pw = powerOf(p, now).power;
  return Math.max(QUANFU.powLo, Math.min(QUANFU.powHi, Math.sqrt(pw / realmPower(p.level))));
}

export function qfActBlock(w: QfWorld, p: Player, ev: QfEvent | null, now: number): string | null {
  const why = qfBlock(w, p, now);
  if (why) return why;
  if (!ev) return '全服秘境眼下没有开着';
  const f = ev.fighters[p.id];
  if ((f?.acts ?? 0) >= QUANFU.acts) return `这一回的 ${QUANFU.acts} 次出手已经用完`;
  if (f && f.lastAt + GAP_MS > now) return `再过 ${Math.max(1, Math.ceil((f.lastAt + GAP_MS - now) / 60_000))} 分才能再出手`;
  return null;
}

export function qfPreview(w: QfWorld, p: Player, ev: QfEvent, now: number): Record<QfStance, number> {
  const f = ev.fighters[p.id];
  const mv = qfMove(ev, now).move;
  const pf = qfPowerFactor(p, now);
  const mate = 1 + QUANFU.mateStep * qfMates(w, ev, p);
  const shou = f?.shou ? QUANFU.shouNext : 1;
  const r = {} as Record<QfStance, number>;
  for (const s of QF_STANCES) r[s] = Math.round(QUANFU.base * qfMult(s, mv) * pf * mate * shou);
  return r;
}

export function qfDuoTargets(w: QfWorld, ev: QfEvent, p: Player, now: number): { f: QfFighter; why: string }[] {
  if (p.npc || !p.sect) return [];
  const out: { f: QfFighter; why: string }[] = [];
  for (const f of qfFighters(ev)) {
    if (f.pid === p.id || f.dmg <= 0 || f.robbed >= QUANFU.duoGotMax) continue;
    const o = w.players.get(f.pid);
    if (!o || o.npc || o.needRebirth) continue;
    if (tongmenSpare(p, o)) continue;
    const mate = mateOf(p, o) && mateMayHarm(p.sect);
    const rival = rivalEdge(p, o) > 0;
    const feud = feudEdge(p, o, now) > 0 || feudEdge(o, p, now) > 0;
    if (!mate && !rival && !feud) continue;
    out.push({ f, why: mate ? '同门，血溪宗门规可夺' : rival ? '对头宗门' : '记着账' });
  }
  return out.sort((a, b) => b.f.dmg - a.f.dmg);
}

export function quanfuAct(w: QfWorld, p: Player, stance: QfStance | 'duo', target: string | undefined, now: number, emit: Emit): GameEvent[] {
  const ev = qfCurrent(w, now);
  const why = qfActBlock(w, p, ev, now);
  if (why || !ev) throw new Error(why ?? '全服秘境眼下没有开着');
  bank(p, now);
  const f = fighterOf(ev, p);
  const mv = qfMove(ev, now);
  const rng = new SeededRng(hashSeed(`${ev.seed}:${p.id}:${f.acts}`));
  const place = placeOf(ev.place);
  const out: GameEvent[] = [];
  if (stance === 'duo') {
    const o = target ? w.players.get(target) : undefined;
    const row = o ? qfDuoTargets(w, ev, p, now).find((x) => x.f.pid === o.id) : undefined;
    if (!o || !row) throw new Error('这个人眼下不能夺');
    if (f.duo >= QUANFU.duoMax) throw new Error(`这一回已夺过 ${QUANFU.duoMax} 次`);
    const tf = row.f;
    const bonus = rivalEdge(p, o) + feudEdge(p, o, now) - feudEdge(o, p, now);
    const pWin = duelWinProb(powerOf(p, now), powerOf(o, now), bonus);
    const ok = rng.nextFloat() < pWin;
    f.acts += 1;
    f.lastAt = now;
    f.duo += 1;
    f.shou = false;
    let amt = 0;
    if (ok) {
      amt = Math.min(QUANFU.duoCap, Math.max(1, Math.round(tf.dmg * QUANFU.duoShare)), tf.dmg);
      tf.dmg -= amt;
      tf.robbed += 1;
      tf.lost += amt;
      f.dmg += amt;
      f.stolen += amt;
      feudNote(p, o, now);
    }
    emit(o.id, [{ kind: 'quanfu_duo_got', place: place.name, from: p.daohao, ok, amt }], now);
    out.push({ kind: 'quanfu_duo', place: place.name, to: o.daohao, ok, amt, pWin, left: QUANFU.acts - f.acts });
  } else {
    if (!QF_STANCES.includes(stance)) throw new Error('没有这种打法');
    const pf = qfPowerFactor(p, now);
    const mates = qfMates(w, ev, p);
    const mult = qfMult(stance, mv.move);
    const jit = 1 + (rng.nextFloat() * 2 - 1) * QUANFU.jitter;
    const dmg = Math.max(1, Math.round(QUANFU.base * mult * pf * (1 + QUANFU.mateStep * mates) * (f.shou ? QUANFU.shouNext : 1) * jit));
    f.acts += 1;
    f.lastAt = now;
    f.hit += dmg;
    f.dmg += dmg;
    f.shou = stance === 'shou';
    ev.hit += dmg;
    out.push({ kind: 'quanfu_hit', place: place.name, boss: place.boss, stance, move: mv.move, dmg, mates, good: (QUANFU.counter[stance]?.[mv.move] ?? 1) > 1, bad: (QUANFU.counter[stance]?.[mv.move] ?? 1) < 1, left: QUANFU.acts - f.acts });
  }

  if (qfHp(ev, now).left <= 0 && ev.status === 'open') {
    ev.by = 'players';
    ev.killer = p.id;
    ev.killerName = p.daohao;
    settle(w, ev, now, emit);
  }
  return out;
}

export function qfSectScores(w: QfWorld, ev: QfEvent): QfSectScore[] {
  const by = new Map<string, { score: number; in: number }>();
  for (const f of qfFighters(ev)) {
    if (!f.sect) continue;
    const x = by.get(f.sect) ?? { score: 0, in: 0 };
    x.score += f.dmg;
    x.in += 1;
    by.set(f.sect, x);
  }
  const real = (sect: string) => [...w.players.values()].filter((o) => !o.npc && o.sect === sect && !o.needRebirth && realmOf(o.level) >= QUANFU.minRealm).length;
  return [...by.entries()]
    .map(([sect, x]) => {
      const of = real(sect);
      return { sect, name: sectById(sect)?.name ?? sect, score: Math.round(x.score / Math.max(of, QUANFU.sectFloor)), in: x.in, of: Math.max(of, x.in) };
    })
    .sort((a, b) => b.score - a.score || a.sect.localeCompare(b.sect));
}

export const caiOn = (): boolean => !TUNE1.off && TUNE1.quanfuCai;

export const caiName = (placeId: string): string => placeOf(placeId).cai.name;

export function caiHave(p: Pick<Player, 'qf'>): { total: number; by: { place: string; name: string; units: number }[] } {
  const m = p.qf?.cai ?? {};
  const by = Object.entries(m).filter(([, n]) => n > 0).map(([place, units]) => ({ place, name: caiName(place), units }));
  return { total: by.reduce((a, x) => a + x.units, 0), by };
}

export const caiShares = (units: number): number => units / QUANFU.caiUnit;

export function caiText(units: number): string {
  const u = QUANFU.caiUnit;
  const CN = ['', '一', '两', '三', '四', '五', '六', '七', '八', '九'];
  const w = Math.floor(units / u);
  const r = units % u;
  const frac = r ? `${r === 1 ? '' : '两个'}${u === 3 ? '三分之一' : `${u}分之一`}` : '';
  if (!w) return `${frac}份`;
  return `${CN[w] ?? w}份${frac ? `又${frac}` : ''}`;
}
function caiAdd(p: Player, placeId: string, units: number, now: number): void {
  const q = p.qf ?? { day: resetDay(now), claimed: 0, seen: '' };
  q.cai = { ...(q.cai ?? {}), [placeId]: (q.cai?.[placeId] ?? 0) + units };
  p.qf = q;
}

export const qfLingshi = (p: Pick<Player, 'level'>): number => QUANFU.lingshiByRealm[Math.min(realmOf(p.level), QUANFU.lingshiByRealm.length - 1)] as number;

export function caiSwapBlock(p: Player, now: number): string | null {
  if (!caiOn()) return '眼下没有这一桩';
  if (p.npc || p.needRebirth) return '眼下换不了';
  const h = caiHave(p);
  if (h.total < QUANFU.caiNeed) return `妖材还差 ${caiShares(QUANFU.caiNeed - h.total)} 份`;
  void now;
  return null;
}
export function quanfuSwap(p: Player, now: number): GameEvent[] {
  const why = caiSwapBlock(p, now);
  if (why) throw new Error(why);
  let left = QUANFU.caiNeed;
  const m = { ...(p.qf?.cai ?? {}) };
  for (const [place] of Object.entries(m).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const t = Math.min(left, m[place] as number);
    m[place] = (m[place] as number) - t;
    left -= t;
    if (left <= 0) break;
  }
  (p.qf as NonNullable<Player['qf']>).cai = m;
  const id = zhuyaoOf(BASE_LOOT_TIER[realmOf(p.level)] as number);
  addItem(p, id);
  return [{ kind: 'quanfu_swap', id, name: item(id).name }];
}

function giveItems(p: Player, rng: SeededRng, kind: 'attend' | 'top' | 'claim', fang: boolean): string[] {
  const tier = BASE_LOOT_TIER[realmOf(p.level)] as number;
  const items: string[] = [];
  const cnt = (x: number) => Math.floor(x) + (rng.nextFloat() < x % 1 ? 1 : 0);

  const zy = (x: number): number => (caiOn() ? 0 : x);
  if (kind === 'claim') {
    for (let i = 0; i < cnt(zy(QUANFU.claimZhuyao)); i++) items.push(zhuyaoOf(tier));
    for (let i = 0; i < cnt(QUANFU.claimHerb); i++) items.push(rollItem(p.level, tier, rng, 'cao'));
    for (let i = 0; i < cnt(QUANFU.claimFu); i++) items.push(rollItem(p.level, tier, rng, 'fu'));
  } else if (kind === 'attend') {
    for (let i = 0; i < cnt(zy(QUANFU.giveZhuyao)); i++) items.push(zhuyaoOf(tier));
    for (let i = 0; i < cnt(QUANFU.giveHerb); i++) items.push(rollItem(p.level, tier, rng, 'cao'));
  } else {
    for (let i = 0; i < cnt(zy(QUANFU.topZhuyao)); i++) items.push(zhuyaoOf(tier));
    if (fang) items.push(fangDrop(tier, rng));
  }
  return items;
}

export function settle(w: QfWorld, ev: QfEvent, at: number, emit: Emit): void {
  if (ev.status === 'done') return;
  const hp = qfHp(ev, at);
  ev.status = 'done';
  ev.endedAt = Math.min(at, ev.end);
  ev.hpMax = hp.max;

  ev.helperDmg = FIX6B_TUNE.quanfuKill ? Math.max(0, hp.max - ev.hit) : hp.helper;
  if (!ev.by) ev.by = 'helpers';
  const fs = qfFighters(ev).sort((a, b) => b.dmg - a.dmg || b.hit - a.hit || a.name.localeCompare(b.name, 'zh'));
  ev.sects = qfSectScores(w, ev);
  const topSect = ev.sects[0];
  const qual = fs.filter((f) => f.acts >= QUANFU.attendActs);
  const topK = Math.max(1, Math.ceil(qual.length / QUANFU.topN));
  const place = placeOf(ev.place);
  ev.top3 = fs.slice(0, 3).map((f) => ({ name: f.name, dmg: f.dmg, ...(f.bot ? { bot: true } : {}), ...(f.sect ? { sect: f.sect } : {}) }));

  const firstReal = qual.find((f) => !f.bot);
  if (FIX6B_TUNE.quanfuKill && firstReal && qual[0] && qual[0].pid === firstReal.pid) {
    const fp = w.players.get(firstReal.pid);
    if (fp && !fp.needRebirth) {
      const q = fp.qf ?? { day: resetDay(at), claimed: 0, seen: '' };
      q.title = { name: `${place.name}首功`, until: Math.min(nextSlot(ev.endedAt ?? at), (ev.endedAt ?? at) + FIX6B_TUNE.quanfuTitleMaxMs) };
      fp.qf = q;
    }
  }
  fs.forEach((f, i) => {
    const p = w.players.get(f.pid);
    if (!p) return;
    const rank = i + 1;
    const rng = new SeededRng(hashSeed(`${ev.seed}:give:${p.id}`));
    const ok = f.acts >= QUANFU.attendActs;
    const qi = qual.findIndex((x) => x.pid === f.pid);
    const isTop = ok && qi >= 0 && qi < topK && f.acts >= QUANFU.topActs;
    const sectTop = !!topSect && f.sect === topSect.sect && ok;
    const items: string[] = [];
    let gong = 0;
    let cai = 0;
    let lingshi = 0;
    const evs: GameEvent[] = [];
    if (ok && !p.needRebirth) {
      items.push(...giveItems(p, rng, 'attend', false));
      if (isTop) items.push(...giveItems(p, rng, 'top', rng.nextFloat() < (qual.length >= 3 && qi === 0 ? QUANFU.firstFangP : QUANFU.topFangP)));
      for (const id of items) addItem(p, id);
      if (caiOn()) {
        cai = QUANFU.caiAttend + (isTop ? QUANFU.caiTop : 0);
        caiAdd(p, ev.place, cai, at);
        lingshi = qfLingshi(p);
        p.lingshi += lingshi;
      }
      const g = qfGong(p, QUANFU.gongAttend + (isTop ? QUANFU.gongTop : 0) + (sectTop ? QUANFU.gongSect : 0), at);
      gong = g.gong;
      evs.push(...g.events);
    }
    ev.results[p.id] = { kind: 'fight', at, acts: f.acts, credit: f.dmg, rank, of: fs.length, items, gong, paid: ok, sectTop, stole: f.stolen, lost: f.lost, cai, lingshi };
    emit(p.id, [{ kind: 'quanfu_done', id: ev.id, place: place.name, boss: place.boss, by: ev.by, paid: ok, first: fs[0]?.name ?? '', rank, of: fs.length, acts: f.acts, credit: f.dmg, items, gong, cai, lingshi, sectTop, sect: topSect?.name ?? '' }, ...evs], at);
  });
  if (fs.length) {
    const first = fs[0] as QfFighter;
    w.rumors.push({ at, kind: 'quanfu', who: first.name, text: `${place.name}|${place.boss}|${ev.by}|${topSect?.name ?? ''}|${ev.killerName ?? ''}|${(ev.top3 ?? []).slice(1).map((x) => x.name).join('、')}` });
  }
}

export function qfClaimBlock(w: QfWorld, p: Player, ev: QfEvent | undefined, now: number): string | null {
  const why = qfBlock(w, p, now);
  if (why) return why;
  if (!ev || ev.status !== 'done') return '这一回还没有收';
  if (now > (ev.endedAt ?? ev.end) + QUANFU.claimHours * HOUR) return '过了日子，领不了了';
  if (ev.results[p.id]?.paid) return '这一回的赏已经领过了';
  if (p.createdAt > ev.end) return '这一回开的时候，你还没入山';
  const q = p.qf && p.qf.day === resetDay(now) ? p.qf : null;
  if ((q?.claimed ?? 0) >= QUANFU.claimDay) return `今天已补领 ${QUANFU.claimDay} 份，明早再来`;
  return null;
}
export function quanfuClaim(w: QfWorld, p: Player, evId: string, now: number): GameEvent[] {
  const ev = (w.quanfu?.events ?? []).find((e) => e.id === evId);
  const why = qfClaimBlock(w, p, ev, now);
  if (why || !ev) throw new Error(why ?? '没有这一回');
  const rng = new SeededRng(hashSeed(`${ev.seed}:claim:${p.id}`));
  const items = giveItems(p, rng, 'claim', false);
  for (const id of items) addItem(p, id);
  const g = qfGong(p, QUANFU.claimGong, now);
  const q = p.qf && p.qf.day === resetDay(now) ? p.qf : { ...(p.qf ?? {}), day: resetDay(now), claimed: 0, seen: p.qf?.seen ?? '' };
  q.claimed += 1;
  p.qf = q;
  const cai = caiOn() ? QUANFU.caiClaim : 0;
  if (cai) caiAdd(p, ev.place, cai, now);
  const prev = ev.results[p.id];
  ev.results[p.id] = { kind: 'claim', at: now, acts: prev?.acts ?? 0, credit: prev?.credit ?? 0, rank: 0, of: qfFighters(ev).length, items, gong: g.gong, paid: true, sectTop: false, stole: 0, lost: 0, cai, lingshi: 0 };
  const place = placeOf(ev.place);
  return [{ kind: 'quanfu_claim', id: ev.id, place: place.name, items, gong: g.gong, cai }, ...g.events];
}

export function qfClaimable(w: QfWorld, p: Player, now: number): QfEvent | null {
  if (QUANFU_TUNE.off || !qfEligible(p)) return null;
  const xs = [...(w.quanfu?.events ?? [])].filter((e) => e.status === 'done').sort((a, b) => b.start - a.start);
  return xs.find((e) => qfClaimBlock(w, p, e, now) === null) ?? null;
}

export function qfCard(w: QfWorld, p: Player): { ev: QfEvent; r: QfResult } | null {
  const seen = p.qf?.seen ?? '';
  const xs = [...(w.quanfu?.events ?? [])].filter((e) => e.status === 'done' && e.results[p.id] && e.id > seen).sort((a, b) => b.start - a.start);
  const ev = xs[0];
  return ev ? { ev, r: ev.results[p.id] as QfResult } : null;
}
export function qfSeen(p: Player, id: string, now: number): void {
  const q = p.qf ?? { day: resetDay(now), claimed: 0, seen: '' };
  if (id > q.seen) q.seen = id;
  p.qf = q;
}

export function quanfuJobs(w: QfWorld, now: number, emit: Emit): { at: number; run: () => void }[] {
  if (QUANFU_TUNE.off) return [];
  const st = qfState(w, now);
  const jobs: { at: number; run: () => void }[] = [];
  for (const start of slotsUpTo(now)) {
    const end = start + OPEN_MS;
    if (end <= st.since || st.events.some((e) => e.id === `qf:${start}`)) continue;
    jobs.push({
      at: start,
      run: () => {
        if (st.events.some((e) => e.id === `qf:${start}`)) return;
        const ev = newEvent(w, start, end);
        st.events.push(ev);
        if (end <= now) settle(w, ev, end, emit);
      },
    });
  }
  for (const ev of st.events) {
    if (ev.status === 'open' && ev.end <= now) jobs.push({ at: ev.end, run: () => void settle(w, ev, ev.end, emit) });
  }

  st.events = st.events.filter((e) => e.status === 'open' || now - e.end < QUANFU.keepDays * DAY);
  return jobs;
}

export function quanfuForceOpen(w: QfWorld, now: number): QfEvent {
  const st = qfState(w, now);
  const cur = qfCurrent(w, now);
  if (cur) return cur;
  const ev = newEvent(w, now, now + OPEN_MS);
  st.events.push(ev);
  return ev;
}

export function quanfuBotStep(w: QfWorld, p: Player, now: number, emit: Emit): GameEvent[] {
  const ev = qfCurrent(w, now);
  if (!ev || !qfEligible(p) || qfBlock(w, p, now)) return [];
  const h = hashSeed(`${ev.seed}:bot:${p.id}`);
  if ((h % 1000) / 1000 >= QUANFU.botCome) return [];
  const [lo, hi] = QUANFU.botActs as readonly [number, number];
  const k = lo + (Math.floor(h / 1000) % (hi - lo + 1));
  const f = ev.fighters[p.id];
  const done = f?.acts ?? 0;
  if (done >= k) return [];

  const t = ev.start + (h % (20 * 60_000)) + done * (GAP_MS + (Math.floor(h / 7) % (12 * 60_000)));
  if (now < t || qfActBlock(w, p, ev, now)) return [];
  const mv = qfMove(ev, now).move;
  const right = (QF_STANCES.find((s) => (QUANFU.counter[s]?.[mv] ?? 1) > 1) ?? 'you') as QfStance;
  const rng = new SeededRng(hashSeed(`${ev.seed}:botpick:${p.id}:${done}`));
  const stance: QfStance = rng.nextFloat() < QUANFU.botRight ? right : (QF_STANCES[Math.floor(rng.nextFloat() * 3)] as QfStance);
  return quanfuAct(w, p, stance, undefined, now, emit);
}
