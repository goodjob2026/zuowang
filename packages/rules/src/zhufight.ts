import { type PowerBreakdown, duelWinProb, gongfaDou, powerOf } from './combat.ts';
import { BASE_LOOT_TIER, FABAO_BONUS, FIX2_TUNE, FIX4_TUNE, FIX6A_TUNE, STORY_BASE_GEAR, STORY_FIRST_MIN, STORY_FOE_GEAR, STORY_FOE_K, STORY_FOE_K_OLD, STORY_ODDS_RUNS, STORY_RETRY_K, TUNE1, TUNE1_FIRST, TUNE1_REST_MS, TUNE1_REST_YZT_MS, ZHENG_VS_MO_BONUS, need, realmPower } from './config.ts';
import { ITEMS, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { sectById } from './sect.ts';
import { type Player, activeGongfa, addItem, bank, campOf, gateOf, levelName, realmOf, removeItem, statusAt } from './player.ts';
import { type Rng, SeededRng, chance, hashSeed } from './rng.ts';
import { catalogFor, priceFor } from './shop.ts';
import { sectOf } from './sect.ts';
import { type ZhuGoal, ZHU_COMMON_N, danHave, gateDanNeed, goalOf, payBank, takeDan, yingItems, zhuAdvance, zhuComplete, zhuSeq, zhuStep, zhuWait } from './zhuxian.ts';

export interface FightWorld {
  players: Map<string, Player>;
}
export interface ZhuFoe {

  id: string | null;
  name: string;

  sub: string;

  head: string;

  qi: string;
  real: boolean;
}
type Out = (id: string, e: GameEvent) => void;
type Z = NonNullable<Player['zhu']> & { qimanLost?: boolean;  storyLost?: Record<string, number>; yztLost?: boolean; yzt?: string;

  rest?: { step: string; until: number };

  foeFix?: { step: string; foe: ZhuFoe; pow: { power: number; yun: number }; bonus: number } };

function realPool(w: FightWorld, p: Player, levels: [number, number], filter?: (o: Player) => boolean): Player[] {
  const real: Player[] = [];
  for (const o of w.players.values()) {
    if (o.npc || o.needRebirth || o.id === p.id) continue;
    if (o.level < levels[0] || o.level > levels[1]) continue;
    if (filter && !filter(o)) continue;
    real.push(o);
  }
  return real.sort((x, y) => x.id.localeCompare(y.id));
}

function realFoe(o: Player, now: number, me?: Player): { foe: ZhuFoe; pow: { power: number; yun: number } } {
  const pw = powerOf(o, now);

  const sn = o.sect ? sectById(o.sect)?.name : undefined;
  const sub = sn ? `${sn}${me?.sect === o.sect ? ' · 同门' : ''} · ${levelName(o.level)}` : levelName(o.level);
  return { foe: { id: o.id, name: o.daohao, sub, head: `por_${o.xingxiang}`, qi: activeGongfa(o).qi ?? 'qing', real: true }, pow: { power: pw.power / pw.statusMult, yun: pw.yun } };
}

export function foeHead(_name: string, _mine?: string): string {
  return 'st_scroll';
}

const clampP = (x: number): number => Math.max(0.12, Math.min(0.92, x));

export const STORY_LOSE_SURE = 2;
export const retryK = (lost: number): number => (FIX2_TUNE.off ? (lost > 0 ? STORY_RETRY_K : 1) : Math.pow(STORY_RETRY_K, Math.max(0, lost)));

const sureAt = (lost: number): boolean => !FIX2_TUNE.off && lost >= STORY_LOSE_SURE;

const anchorOf = (p: Player): number => realmPower(p.level) * (1 + STORY_FOE_GEAR);

export function fightBase(p: Player, now: number): PowerBreakdown {
  const own = sectOf(p)?.gongfa.find((id) => (p.inv[id] ?? 0) > 0 || p.gongfa === id);
  const c: Player = { ...p, gongfa: own ?? p.gongfa, status: 'ok', statusUntil: 0 };
  const b = powerOf(c, now, []);
  const kit = (FABAO_BONUS[BASE_LOOT_TIER[realmOf(p.level)] as number] as number) * STORY_BASE_GEAR;
  return { ...b, power: b.power + b.base * kit };
}

interface Cand {
  foe: ZhuFoe;
  pow: { power: number; yun: number };
  bonus: number;
}

interface Prep {
  mine: PowerBreakdown;
  lost: number;
  sure: boolean;

  pooled: boolean;
  cands: Cand[];
  stepId: string;
}

export function firstTarget(k: number): number {
  if (TUNE1.off || !TUNE1.firstOdds) return STORY_FIRST_MIN;
  const F = TUNE1_FIRST;
  return Math.max(F.lo, Math.min(F.hi, F.base - F.slope * (k - 1)));
}
function squeeze(mine: PowerBreakdown, power: number, yun: number, bonus: number, k = 1): number {
  const odds = (f: number) => clampP(duelWinProb(mine, { power: power * f, yun }, bonus));
  const target = firstTarget(k);
  if (FIX2_TUNE.off || odds(1) >= target) return 1;
  let lo = 0.02;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (odds(mid) >= target) lo = mid;
    else hi = mid;
  }
  return lo;
}

function prepare(w: FightWorld, p: Player, now: number, neutral = false): Prep | null {
  const pr = prepare0(w, p, now, neutral);
  const g = fightGoal(p);
  if (!pr || !g?.foe || STORY_FOES[pr.stepId]) return pr;
  return { ...pr, cands: pr.cands.map((c) => (c.foe.real ? { ...c, foe: { id: c.foe.id, name: g.foe.name, sub: g.foe.sub ?? c.foe.sub, head: foeHead(g.foe.name, p.xingxiang), qi: g.foe.qi ?? c.foe.qi, real: false } } : c)) };
}
function prepare0(w: FightWorld, p: Player, now: number, neutral = false): Prep | null {
  const s = zhuStep(p);
  if (!s || !p.zhu) return null;
  const z = p.zhu as Z;
  const lost = (z.storyLost ?? {})[s.id] ?? 0;
  const mine = powerOf(p, now);
  const bm = fightBase(p, now);
  if (STORY_FOES[s.id]) {
    const { foe } = STORY_FOES[s.id] as StoryFight;
    const qi = s.id === 'c1_qiman';
    const kk = storyK(p, s.id, neutral);
    const base = anchorOf(p) * kk;
    const f = squeeze(bm, base, 0, 0, kk);
    return { mine, lost, sure: qi ? !!z.qimanLost : sureAt(lost), pooled: false, stepId: s.id, cands: [{ foe, pow: { power: base * f * (qi ? 1 : retryK(lost)), yun: 0 }, bonus: 0 }] };
  }
  const g = fightGoal(p);
  if (!g) return null;
  const sect = sectOf(p);
  const realm = realmOf(p.level);
  const levels: [number, number] = [realm * 4, realm * 4 + 3];
  let pool: Player[] = [];
  if (g.real === 'rival') {
    const other = sect?.side === 'zheng' ? 'mo' : 'zheng';
    const all = realPool(w, p, levels, (o) => campOf(o) === other);
    const rivals = sect ? all.filter((o) => o.sect === sect.rival) : [];
    pool = rivals.length ? rivals : all;
  } else if (g.real === 'any') pool = realPool(w, p, levels, (o) => !!o.sect && o.sect !== p.sect);
  else if (g.real === 'same') pool = realPool(w, p, levels, (o) => !!o.sect && o.sect === p.sect);
  const rk = retryK(lost);
  const kg = sectFightK(p, g, neutral);
  let cands: Cand[];

  let fixed = !FIX4_TUNE.off && z.foeFix && z.foeFix.step === s.id ? z.foeFix : null;
  if (pool.length && !fixed && !FIX4_TUNE.off) {
    const pick = pool[Math.floor(new SeededRng(hashSeed(`${p.id}:foefix:${s.id}`)).nextFloat() * pool.length)] as Player;
    const { foe, pow } = realFoe(pick, now, p);
    fixed = { step: s.id, foe, pow, bonus: g.real === 'rival' ? ZHENG_VS_MO_BONUS : 0 };
    z.foeFix = fixed;
  }
  if (fixed) {
    const f = squeeze(bm, fixed.pow.power, fixed.pow.yun, fixed.bonus, kg);
    return { mine, lost, sure: sureAt(lost), pooled: false, cands: [{ foe: fixed.foe, pow: { power: fixed.pow.power * f * rk, yun: fixed.pow.yun }, bonus: fixed.bonus }], stepId: s.id };
  }
  if (pool.length) {
    cands = pool.map((o) => {
      const { foe, pow } = realFoe(o, now, p);
      const bonus = g.real === 'rival' ? ZHENG_VS_MO_BONUS : 0;
      const f = squeeze(bm, pow.power, pow.yun, bonus, kg);
      return { foe, pow: { power: pow.power * f * rk, yun: pow.yun }, bonus };
    });
  } else {
    const base = anchorOf(p) * kg;
    const f = squeeze(bm, base, 0, 0, kg);
    cands = [{ foe: { id: null, name: g.foe.name, sub: g.foe.sub ?? levelName(p.level), head: foeHead(g.foe.name, p.xingxiang), qi: g.foe.qi, real: false }, pow: { power: base * f * rk, yun: 0 }, bonus: 0 }];
  }
  return { mine, lost, sure: sureAt(lost), pooled: pool.length > 0, cands, stepId: s.id };
}

function draw(pr: Prep, rng: Rng): { cand: Cand; won: boolean; pWin: number } {
  const cand = (pr.pooled ? pr.cands[Math.floor(rng.nextFloat() * pr.cands.length)] : pr.cands[0]) as Cand;
  if (pr.sure) return { cand, won: true, pWin: 1 };
  const pWin = clampP(duelWinProb(pr.mine, cand.pow, cand.bonus));
  return { cand, won: chance(rng, pWin), pWin };
}

function fight(p: Player, pow: { power: number; yun: number }, now: number, rng: Rng, bonus = 0): { won: boolean; pWin: number } {
  const pWin = clampP(duelWinProb(powerOf(p, now), pow, bonus));
  return { won: chance(rng, pWin), pWin };
}

export function healHerbOf(p: Player): { id: string; name: string; n: number } | null {
  const hs = Object.entries(p.inv)
    .filter(([id, n]) => n > 0 && ITEMS.has(id) && ITEMS.get(id)?.cat === 'cao' && ITEMS.get(id)?.effect === 'heal')
    .sort((a, b) => (ITEMS.get(a[0])?.tier ?? 0) - (ITEMS.get(b[0])?.tier ?? 0) || a[0].localeCompare(b[0]));
  const h = hs[0];
  return h ? { id: h[0], name: ITEMS.get(h[0])?.name ?? '', n: h[1] } : null;
}

export function restLeft(p: Player, now: number, stepId?: string): number {
  const r = (p.zhu as Z | undefined)?.rest;
  if (!r || (stepId !== undefined && r.step !== stepId)) return 0;
  if (statusAt(p, now) !== 'hurt') return 0;
  return Math.max(0, r.until - now);
}
const restText = (ms: number): string => `带着轻伤，歇过再打：还要歇 ${Math.max(1, Math.ceil(ms / 60_000))} 分；吃一株疗伤的草药，当场就好`;

function loseHurt(p: Player, now: number, stepId: string, ms: number, out: GameEvent[]): { until: number; ms: number; herb: { id: string; name: string; n: number } | null } | null {
  if (TUNE1.off || !TUNE1.loseHurt || !p.zhu) return null;
  const st = statusAt(p, now);
  if (st === 'dying') return null;
  bank(p, now);
  const until = now + ms;
  if (st === 'ok') {
    p.status = 'hurt';
    p.statusUntil = until;
    out.push({ kind: 'status', status: 'hurt', until, ms });
  } else p.statusUntil = Math.max(p.statusUntil, until);
  (p.zhu as Z).rest = { step: stepId, until };
  return { until, ms, herb: healHerbOf(p) };
}

export function restView(p: Player, now: number): { until: number; left: number; herb: { id: string; name: string; n: number } | null } | null {
  const left = restLeft(p, now);
  return left > 0 ? { until: now + left, left, herb: healHerbOf(p) } : null;
}
const EMPTY: FightWorld = { players: new Map() };

export function fightOdds(p: Player, now: number, w?: FightWorld, neutral = false): number | null {
  const pr = prepare(w ?? EMPTY, p, now, neutral);
  if (!pr) return null;
  if (pr.sure) return 1;

  if (FIX6A_TUNE.off) {
    const rng = new SeededRng(hashSeed(FIX4_TUNE.off ? `${p.id}:odds:${pr.stepId}:${pr.lost}` : `${p.id}:odds:${pr.stepId}`));
    let win = 0;
    for (let i = 0; i < STORY_ODDS_RUNS; i++) if (draw(pr, rng).won) win += 1;
    return win / STORY_ODDS_RUNS;
  }
  return oddsExact(pr);
}

function oddsExact(pr: Prep): number {
  if (pr.sure) return 1;
  return pr.cands.reduce((s, c) => s + clampP(duelWinProb(pr.mine, c.pow, c.bonus)), 0) / pr.cands.length;
}

export function fightOddsBy(p: Player, now: number, w?: FightWorld): number | null {
  if (TUNE1.off || !TUNE1.firstOdds) return null;
  const a = fightOdds(p, now, w);
  const b = fightOdds(p, now, w, true);
  if (a === null || b === null) return null;
  const half = Math.round(((a - b) * 100) / 5);
  return half === 0 ? null : half;
}

export function fightPWin(p: Player, now: number, w?: FightWorld): number | null {
  const pr = prepare(w ?? EMPTY, p, now);
  return pr ? oddsExact(pr) : null;
}
const CN_CHENG = ['', '一', '两', '三', '四', '五', '六', '七', '八', '九'];

export function oddsWord(p: number): string {
  if (p >= 1) return '必胜';
  const h = Math.min(19, Math.floor(p * 20 + 1e-9));
  if (h < 2) return '不足一成';
  const w = CN_CHENG[Math.floor(h / 2)] as string;
  return h % 2 ? `${w}成半` : `约${w}成`;
}

export function sectGongfaOff(p: Player): string | null {
  const ids = (p.sect ? sectById(p.sect)?.gongfa : undefined) ?? [];
  if (!ids.length || ids.includes(p.gongfa ?? '')) return null;
  return ids.find((id) => (p.inv[id] ?? 0) > 0) ?? null;
}

export function sectGongfaPlus(p: Player, now: number, w?: FightWorld): { id: string; pct: number; to: number | null; toWord: string | null } | null {
  const id = sectGongfaOff(p);
  if (!id) return null;
  const c = structuredClone(p);
  c.gongfa = id;
  const a = powerOf(p, now);
  const b = powerOf(c, now);
  if (!(b.power > a.power * 1.002 || b.yun > a.yun)) return null;

  const pct = FIX6A_TUNE.off ? Math.max(0, Math.round((b.power / Math.max(1, a.power) - 1) * 100)) : Math.max(0, Math.round((gongfaDou(c) - gongfaDou(p)) * 100));
  const o1 = fightOdds(p, now, w);
  const o2 = o1 === null ? null : (fightOdds(c, now, w) ?? o1);
  return { id, pct, to: o2, toWord: o2 === null ? null : oddsWord(o2) };
}
export interface LoseTip {
  text: string;
  go: 'bag' | 'gongfa' | 'shop' | 'home';

  to: number;
}

export function loseTips(p: Player, now: number, w?: FightWorld): LoseTip[] {
  const base = fightOdds(p, now, w);
  if (base === null || base >= 0.91) return [];
  const after = (mut: (c: Player) => void): number => {
    const c = structuredClone(p);
    mut(c);
    return fightOdds(c, now, w) ?? 0;
  };
  const out: LoseTip[] = [];
  const best = (cs: { id: string; mut: (c: Player) => void; text: (name: string, to: number) => string; go: LoseTip['go'] }[]) => {
    let top: { text: string; to: number; go: LoseTip['go'] } | null = null;
    for (const x of cs) {
      const o = after(x.mut);
      if (o > base + 0.005 && (!top || o > top.to + 0.0001)) top = { text: x.text(item(x.id).name, o), to: o, go: x.go };
    }
    if (top) out.push({ text: top.text, go: top.go, to: top.to });
  };

  const sg = base < 0.6 ? sectGongfaPlus(p, now, w) : null;
  const sgf = sg?.id ?? null;
  const sgfShown = !!sg;
  if (sg) out.push({ text: `去功法换上本门功法「${item(sg.id).name}」，斗法加成多 ${Math.max(1, sg.pct)}%${sg.to !== null ? `，把握${oddsWord(sg.to)}` : ''}`, go: 'gongfa', to: sg.to ?? base });
  if (statusAt(p, now) === 'hurt') {
    const o = after((c) => {
      c.status = 'ok';
      c.statusUntil = 0;
    });
    if (o > base + 0.005) out.push({ text: `养好伤（带着伤战力折了两成），养好把握${oddsWord(o)}`, go: 'home', to: o });
  }
  const owned = (cat: string) => Object.entries(p.inv).filter(([id, n]) => n > 0 && ITEMS.has(id) && ITEMS.get(id)?.cat === cat).map(([id]) => id);
  best(owned('fabao').filter((id) => !p.loadout.includes(id)).map((id) => ({ id, mut: (c: Player) => void c.loadout.push(id), text: (n: string, to: number) => `去行囊把「${n}」带上，把握${oddsWord(to)}`, go: 'bag' as const })));
  best(owned('gongfa').filter((id) => id !== p.gongfa && !(sgfShown && id === sgf)).map((id) => ({ id, mut: (c: Player) => void (c.gongfa = id), text: (n: string, to: number) => `去功法换上「${n}」，把握${oddsWord(to)}`, go: 'gongfa' as const })));
  const fuIds = owned('fu').filter((id) => !p.loadout.includes(id) && ITEMS.get(id)?.effect === 'dou');
  if (fuIds.length) best(fuIds.map((id) => ({ id, mut: (c: Player) => void c.loadout.push(id), text: (n: string, to: number) => `去行囊把「${n}」带上，把握${oddsWord(to)}`, go: 'bag' as const })));
  else {

    const shop = catalogFor(p).filter((s) => ITEMS.get(s.id)?.cat === 'fu' && ITEMS.get(s.id)?.effect === 'dou' && priceFor(p, s.id, s.price) <= p.lingshi);
    best(shop.map((s) => ({ id: s.id, mut: (c: Player) => (addItem(c, s.id, 1), void c.loadout.push(s.id)), text: (n: string, to: number) => `去坊市买一张「${n}」（${priceFor(p, s.id, s.price)} 灵石），带上${oddsWord(to)}`, go: 'shop' as const })));
  }
  return out.slice(0, 3);
}

export function powerGapWord(m: number, f: number): string {
  const lo = Math.min(m, f);
  const d = lo > 0 ? Math.abs(m - f) / lo : 1;
  const who = m >= f ? '你' : '他';
  return d < 0.1 ? '两下相差不多' : d < 0.3 ? `${who}占上风` : `${who}明显占优`;
}

export function powerContradicts(m: number, f: number, pWin: number): boolean {
  if (!(pWin > 0)) return false;
  return (m >= f * 1.1 && pWin < 0.85) || (f >= m * 1.1 && pWin > 0.45);
}
function loseDiag(p: Player, now: number, pr: Prep, cand: Cand, lost: number, pWin = 0): { mine: number; foe: number; lines: string[] } {
  const m = Math.round(pr.mine.power);
  const f = Math.round(cand.pow.power);
  const gap = f > m ? Math.max(1, Math.round(((f - m) / m) * 10)) : 0;

  const lucky = FIX6A_TUNE.off || pWin >= 0.7;
  const head =
    gap > 0
      ? [`你的战力约 ${m}，他约 ${f}，差了 ${gap} 成。`, `他的战力约 ${f}，你只有 ${m}。`, `两下一比，你 ${m}、他 ${f}，你矮了 ${gap} 成。`]
      : lucky
        ? [`你的战力约 ${m}，他约 ${f}，你不落下风，这一阵是手气背了些。`, `战力你 ${m}、他 ${f}，输在一招之差，不是本事不够。`, `你 ${m}、他 ${f}，胜负只差一口气，下回未必如此。`]
        : [`你的战力约 ${m}，他约 ${f}，本就只有${oddsWord(pWin)}的把握，这一阵没赢下来，不算冤。`, `战力你 ${m}、他 ${f}，${powerGapWord(m, f)}；这一阵${oddsWord(pWin)}的把握，输赢各占几分。`, `你 ${m}、他 ${f}，把握只有${oddsWord(pWin)}，这一阵没占着便宜。`];

  const squeezed = powerContradicts(m, f, pWin);
  const lines = [squeezed ? ([`${cand.foe.name}留着后手，这一阵${oddsWord(pWin)}的把握，没赢下来，不算冤。`, `这一阵${oddsWord(pWin)}的把握，${cand.foe.name}留着后手，输赢各占几分。`, `${cand.foe.name}留着后手，这一阵把握${oddsWord(pWin)}，没占着便宜。`][lost % 3] as string) : (head[lost % head.length] as string)];
  const hurt = statusAt(p, now) === 'hurt';
  const fabao = p.loadout.filter((id) => ITEMS.get(id)?.cat === 'fabao').length;
  const fu = p.loadout.filter((id) => ITEMS.get(id)?.effect === 'dou').length;
  if (hurt) lines.push('你带着伤，战力折了两成。');
  else if (!fabao && !fu) lines.push('身上没带法宝，也没带斗法的符。');
  else if (!fabao) lines.push('身上没带攻伐的法宝。');
  return { mine: m, foe: f, lines: lines.slice(0, 2) };
}
const CN_N = ['零', '一', '两', '三', '四', '五'];

export function loseNextLines(o: { pWin: number; next: number | null; hurtP?: number | null; lostN: number }): string[] {
  if (o.next === null) return [];
  const nw = oddsWord(o.next);

  if (o.next >= 1) return ['再来：必胜', `前头输过${CN_N[Math.min(5, Math.max(1, o.lostN))]}回，这一回他拦不住你`];
  const pw = oddsWord(o.pWin);

  const out = nw === pw ? [`再来：仍是${nw}`, '输了一回，他弱了几分，数还在这一档'] : [`再来：${nw}`, `这一阵是${pw}，输了一回，他的路数被你摸熟，弱了几分`];

  if (typeof o.hurtP === 'number' && oddsWord(o.hurtP) !== nw && o.hurtP < o.next) out.push(`带伤上场，只剩八成战力，此刻${oddsWord(o.hurtP)}，歇好了，回到${nw}`);
  return out;
}

export function nextFields(pWin: number, next: number | null, hurtP: number | null, lostN: number): Record<string, unknown> {
  return { next, nextLines: loseNextLines({ pWin, next, hurtP, lostN }), ...(next !== null && next >= 1 ? { nextSure: true } : {}) };
}
const duelEv = (what: string, r: { won: boolean; pWin: number }, foe: ZhuFoe, extra: Record<string, unknown> = {}): GameEvent => ({ kind: 'zhu_duel', what, won: r.won, pWin: r.pWin, foe: { name: foe.name, sub: foe.sub, head: foe.head, qi: foe.qi, real: foe.real }, ...extra });
function onStep(p: Player, id: string): Z {
  const s = zhuStep(p);
  if (!s || !p.zhu || s.id !== id) throw new Error('眼下没有这桩事');
  if (zhuWait(p)) throw new Error('修为还不够');
  if (p.needRebirth) throw new Error('尚未转世');
  if (p.stay) throw new Error('人在秘境里，出来再说');
  if (p.youli) throw new Error('在外游历，回来再说');
  return p.zhu as Z;
}
const noDying = (p: Player, now: number) => {
  if (statusAt(p, now) === 'dying') throw new Error('重伤濒死，动不了手');
};

interface StoryFight {
  foe: ZhuFoe;

  base: number;
}

export const STORY_FOES: Record<string, StoryFight> = {
  c1_qiman: { foe: { id: null, name: '墨大夫', sub: '练气 · 圆满', head: 'nw_npc_mo_daifu', qi: 'mu', real: false }, base: STORY_FOE_K.qiman.base },
  c1_yelang: { foe: { id: null, name: '金光上人', sub: '野狼帮 · 供奉', head: 'st_scroll', qi: 'huo', real: false }, base: STORY_FOE_K.yelang.base },
  c1_mofu: { foe: { id: null, name: '欧阳飞天', sub: '独霸山庄 · 庄主', head: 'st_scroll', qi: 'jian', real: false }, base: STORY_FOE_K.mofu.base },
};

export function storyK(p: Player, id: string, neutral = false): number {
  const k = neutral ? {} : (p.zhu?.picks ?? {});
  const z = (neutral ? {} : (p.zhu ?? {})) as Z;
  const t = TUNE1.off || !TUNE1.ch1 ? STORY_FOE_K_OLD : STORY_FOE_K;
  if (id === 'c1_qiman') return t.qiman.base * (k.c1_tanpai === 'cang' ? t.qiman.cang : k.c1_tanpai === 'shi' ? t.qiman.shi : 1) * (z.du ? t.qiman.du : 1) * (k.c1_beizhan === 'luo' ? t.qiman.luo : 1);

  if (id === 'c1_yelang') {
    const y = t.yelang;
    const m = y.base * (k.c1_zhangtie === 'dai' ? y.dai : 1) * (k.c1_lifeiyu === 'jiu' ? y.jiu : k.c1_lifeiyu === 'xie' ? y.xie : 1) * (k.c1_beizhan === 'luo' ? y.luo : 1) * (k.c1_yuzitong === 'tao' ? y.tao : k.c1_yuzitong === 'liu' ? y.liu : 1);
    return Math.max(y.lo, Math.min(y.hi, m));
  }
  if (id === 'c1_mofu') return t.mofu.base * (k.c1_zhangtie === 'dai' ? t.mofu.dai : 1);
  throw new Error('眼下没有这桩事');
}

export function storyBlock(p: Player, now: number): string | null {
  const s = zhuStep(p);
  if (!s || !STORY_FOES[s.id]) return '眼下没有这桩事';
  if (zhuWait(p)) return '修为还不够';
  if (p.stay) return '人在秘境里，出来再说';
  if (p.youli) return '在外游历，回来再说';
  if (statusAt(p, now) === 'dying') return '重伤濒死，动不了手';
  if (p.needRebirth) return '尚未转世';
  const z = p.zhu as Z;
  return null;
}

export function zhuStoryFight(p: Player, now: number, rng: Rng): GameEvent[] {
  const why = storyBlock(p, now);
  if (why) throw new Error(why);
  const s = zhuStep(p) as NonNullable<ReturnType<typeof zhuStep>>;
  const z = p.zhu as Z;
  const pr = prepare(EMPTY, p, now) as Prep;
  const { cand, won, pWin } = draw(pr, rng);
  const lost = pr.lost;
  const again = s.id === 'c1_qiman' && !!z.qimanLost;
  const sure = pr.sure && s.id !== 'c1_qiman';
  const r = { won, pWin };
  const base: Record<string, unknown> = { step: s.id, again, retry: lost > 0, lost, sure };
  if (r.won) {
    delete z.qimanLost;
    delete z.storyLost;
    return [duelEv('story', r, cand.foe, base), ...zhuAdvance(p, s.id, now)];
  }

  if (s.id === 'c1_qiman') z.qimanLost = true;
  else (z.storyLost ??= {})[s.id] = lost + 1;

  const next = fightOdds(p, now);
  return [duelEv('story', r, cand.foe, { ...base, diag: loseDiag(p, now, pr, cand, lost, pWin), tips: s.id === 'c1_qiman' ? [] : loseTips(p, now), left: Math.max(0, STORY_LOSE_SURE - lost - 1), ...nextFields(pWin, next, null, s.id === 'c1_qiman' ? 1 : lost + 1) })];
}

type FightGoal = Extract<ZhuGoal, { kind: 'fight' }>;
const fightGoal = (p: Player): FightGoal | null => {
  const s = zhuStep(p);

  const g = s ? goalOf(p, s) : null;
  return g?.kind === 'fight' ? g : null;
};

export function sectFightBlock(p: Player, now: number): string | null {
  const s = zhuStep(p);
  if (!s || !fightGoal(p)) return '眼下没有这桩事';
  if (!p.sect) return '先另投一家宗门';
  if (zhuWait(p)) return '修为还不够';
  const rl = restLeft(p, now, s.id);
  if (rl > 0) return restText(rl);
  if (p.stay) return '人在秘境里，出来再说';
  if (p.youli) return '在外游历，回来再说';
  if (statusAt(p, now) === 'dying') return '重伤濒死，动不了手';
  if (p.needRebirth) return '尚未转世';
  return null;
}

export function sectFightK(p: Player, g: FightGoal, neutral = false): number {

  let k = g.weak;
  if (neutral) return k;
  for (const wb of [...(g.weakBy ? [g.weakBy] : []), ...(g.weakByMore ?? [])]) {
    const c = p.zhu?.picks[wb.by];
    if (c !== undefined && Object.hasOwn(wb, c) && typeof wb[c] === 'number') k *= wb[c] as number;
  }
  return k;
}

export function zhuSectFight(w: FightWorld, p: Player, now: number, rng: Rng, out: Out): GameEvent[] {
  const why = sectFightBlock(p, now);
  if (why) throw new Error(why);
  const s = zhuStep(p) as NonNullable<ReturnType<typeof zhuStep>>;
  const g = fightGoal(p) as FightGoal;
  const z = p.zhu as Z;
  const n = g.n ?? 1;
  const pr = prepare(w, p, now) as Prep;
  const { cand, won, pWin } = draw(pr, rng);
  const lost = pr.lost;
  const foe = cand.foe;
  const r = { won, pWin };
  if (foe.id) out(foe.id, { kind: 'zhu_met', what: `sect_${s.id}`, by: p.daohao, won: !r.won, ...(g.real === 'same' ? { friendly: true } : {}) });
  const ev: GameEvent[] = [];
  if (r.won) {
    z.prog += 1;
    if (z.storyLost) delete z.storyLost[s.id];
    const done = z.prog >= n;
    ev.push(duelEv('story', r, foe, { step: s.id, again: false, retry: lost > 0, lost, sure: pr.sure, n, prog: Math.min(z.prog, n), done }));
    if (done) ev.push(...zhuComplete(p, s.id, now));
    return ev;
  }
  (z.storyLost ??= {})[s.id] = lost + 1;

  const diag = loseDiag(p, now, pr, cand, lost, pWin);
  const tips = loseTips(p, now, w);
  const hurt = loseHurt(p, now, s.id, TUNE1_REST_MS, ev);
  const healed = structuredClone(p);
  healed.status = 'ok';
  healed.statusUntil = 0;
  const next = fightOdds(hurt ? healed : p, now, w);
  const hurtOdds = hurt ? fightOdds(p, now, w) : null;
  ev.unshift(duelEv('story', r, foe, { step: s.id, again: false, retry: lost > 0, lost, sure: false, n, prog: z.prog, done: false, diag, tips, left: Math.max(0, STORY_LOSE_SURE - lost - 1), ...nextFields(pWin, next, hurtOdds, lost + 1), ...(hurt ? { hurt } : {}) }));
  return ev;
}

export function sectFightState(p: Player): { n: number; prog: number; lost: boolean } | null {
  const g = fightGoal(p);
  if (!g) return null;
  const z = p.zhu as Z;
  return { n: g.n ?? 1, prog: z.prog, lost: ((z.storyLost ?? {})[zhuStep(p)?.id ?? ''] ?? 0) > 0 };
}

export function jiBlock(p: Player, now: number): string | null {
  const s = zhuStep(p);
  if (!s || s.goal.kind !== 'gate') return '眼下没有这桩事';
  if (!p.sect) return '先另投一家宗门';
  const w = zhuWait(p);
  if (w) return w.full ? '修为还没圆满：再采些灵气' : '修为还不够';
  const rl = restLeft(p, now, 'yzt');
  if (rl > 0) return restText(rl);
  if (p.stay) return '人在秘境里，出来再说';
  if (p.youli) return '在外游历，回来再说';
  if (statusAt(p, now) === 'dying') return '重伤濒死，冲不了关';
  if (gateOf(p.level) !== 0 || p.xiuwei < need(p.level)) return '修为还没圆满：再采些灵气';
  const lack = gateDanNeed(p) - danHave(p);
  if (lack > 0) return `筑基：还差 ${lack} 粒筑基丹`;
  return null;
}

export const YZT_K = 1.0;
export const YZT_FOE: ZhuFoe = { id: null, name: '余子童', sub: '夺舍的元神', head: 'st_scroll', qi: 'mo', real: false };

export function zhuJi(p: Player, now: number, rng: Rng): GameEvent[] {
  const why = jiBlock(p, now);
  if (why) throw new Error(why);
  const s = zhuStep(p) as NonNullable<ReturnType<typeof zhuStep>>;
  const z = p.zhu as Z;
  const ev: GameEvent[] = [];
  if (p.zhu?.picks.c1_yuzitong === 'liu' && z.yzt !== 'mie') {

    const mine = fightBase(p, now);
    const again = !!z.yztLost;
    const r = again ? { won: true, pWin: 1 } : fight(p, { power: mine.power * YZT_K, yun: 0 }, now, rng);
    ev.push(duelEv('yzt', r, YZT_FOE, { again, step: s.id }));
    if (!r.won) {
      z.yztLost = true;

      const hurt = loseHurt(p, now, 'yzt', TUNE1_REST_YZT_MS, ev);

      if (hurt) ev[0] = duelEv('yzt', r, YZT_FOE, { again, step: s.id, hurt, ...nextFields(r.pWin, 1, null, 1) });
      else ev[0] = duelEv('yzt', r, YZT_FOE, { again, step: s.id, ...nextFields(r.pWin, 1, null, 1) });
      return ev;
    }
    delete z.yztLost;
    z.yzt = 'mie';
  }
  takeDan(p, gateDanNeed(p));
  bank(p, now);
  p.xiuwei = 0;
  p.gateFails = 0;
  p.gateFullSince = 0;
  p.level += 1;
  if (p.level > p.maxLevel) p.maxLevel = p.level;
  ev.push({ kind: 'breakthrough', gate: 0, rate: 1, ok: true, strikes: 0, outcome: 'ok', level: p.level });

  const paid = payBank(p);
  if (paid) ev.push({ kind: 'zhu_bank_pay', xiuwei: paid.xiuwei, lingshi: paid.lingshi, over: paid.over, ...(paid.rike ? { rike: paid.rike } : {}) });
  ev.push({ kind: 'zhu_ji', step: s.id });
  ev.push(...zhuComplete(p, s.id, now));
  return ev;
}

export function yingBlock(p: Player, now: number): string | null {
  const s = zhuStep(p);
  if (!s || s.goal.kind !== 'ying') return '眼下没有这桩事';
  if (!p.sect) return '先另投一家宗门';
  const w = zhuWait(p);
  if (w) return w.full ? '修为还没圆满：再采些灵气' : '修为还不够';
  if (p.stay) return '人在秘境里，出来再说';
  if (p.youli) return '在外游历，回来再说';
  if (statusAt(p, now) === 'dying') return '重伤濒死，冲不了关';
  if (gateOf(p.level) !== 2 || p.xiuwei < need(p.level)) return '修为还没圆满：再采些灵气';
  const lack = yingItems(p).filter((x) => !x.have);
  if (lack.length) return `结婴：还差${lack.map((x) => x.name).join('、')}`;
  return null;
}

export function zhuYing(p: Player, now: number): GameEvent[] {
  const why = yingBlock(p, now);
  if (why) throw new Error(why);
  const s = zhuStep(p) as NonNullable<ReturnType<typeof zhuStep>>;
  const ev: GameEvent[] = [];
  const g = s.goal as { need: string[] };
  for (const id of g.need) if ((p.inv[id] ?? 0) > 0) removeItem(p, id);
  bank(p, now);
  p.xiuwei = 0;
  p.gateFails = 0;
  p.gateFullSince = 0;
  p.level += 1;
  if (p.level > p.maxLevel) p.maxLevel = p.level;
  ev.push({ kind: 'breakthrough', gate: 2, rate: 1, ok: true, strikes: 0, outcome: 'ok', level: p.level });
  const paid = payBank(p);
  if (paid) ev.push({ kind: 'zhu_bank_pay', xiuwei: paid.xiuwei, lingshi: paid.lingshi, over: paid.over, ...(paid.rike ? { rike: paid.rike } : {}) });
  ev.push({ kind: 'zhu_ying', step: s.id });
  ev.push(...zhuComplete(p, s.id, now));
  return ev;
}

export function yingByStory(p: Player): boolean {
  if (!p.zhu || p.zhu.old || gateOf(p.level) !== 2) return false;
  const seq = zhuSeq(p);
  const gi = seq.findIndex((x) => x.goal.kind === 'ying');
  return gi >= 0 && p.zhu.at <= gi;
}

export function zhujiByStory(p: Player): boolean {
  if (!p.zhu || gateOf(p.level) !== 0) return false;
  const seq = zhuSeq(p);
  const gi = seq.findIndex((x) => x.goal.kind === 'gate');
  return gi >= 0 ? p.zhu.at <= gi : p.zhu.at < ZHU_COMMON_N;
}

export function zhuFight(w: FightWorld, p: Player, now: number, rng: Rng, out: Out): GameEvent[] {
  const s = zhuStep(p);
  if (s && STORY_FOES[s.id]) return zhuStoryFight(p, now, rng);
  if (s && fightGoal(p)) return zhuSectFight(w, p, now, rng, out);
  throw new Error('眼下没有这桩事');
}
