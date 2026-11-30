import { DAY, HOUR, TONGMEN, TONGMEN_TUNE } from './config.ts';
import { duelWinProb, powerOf } from './combat.ts';
import type { GameEvent } from './events.ts';
import { type Player, awayAt, bank, catchupZuo, grantXiuweiHours, isActive, realmOf, statusAt } from './player.ts';
import { SeededRng, hashSeed } from './rng.ts';
import { sectById } from './sect.ts';
import { shimenGainFlat, shimenRank } from './shimen.ts';
import { TRUST_GAIN, addTrust } from './trust.ts';
import { CATCHUP_RATE } from './config.ts';
import { resetDay } from './time.ts';

export function mateOf(a: Pick<Player, 'id' | 'sect' | 'npc'>, b: Pick<Player, 'id' | 'sect' | 'npc'>): boolean {
  if (TONGMEN_TUNE.off) return false;
  return !!a.sect && a.sect === b.sect && a.id !== b.id && !a.npc && !b.npc;
}

export const mateMayHarm = (sect: string | undefined): boolean => sect === 'xuexi';

export const tongmenSpare = (a: Pick<Player, 'id' | 'sect' | 'npc'>, b: Pick<Player, 'id' | 'sect' | 'npc'>): boolean => mateOf(a, b) && !mateMayHarm(a.sect);

export type HarmKind = 'raid' | 'hunt' | 'foe' | 'bounty' | 'rob';
const HARM_WORD: Record<HarmKind, string> = {
  raid: '同门洞府，门规不许闯',
  hunt: '同门之间，门规不许追杀',
  foe: '同门不得结仇，门规不许点他为仇家',
  bounty: '同门不得悬赏，门规不许',
  rob: '同门手里的宝物，门规不许夺',
};

export function tongmenHarmBlock(a: Pick<Player, 'id' | 'sect' | 'npc'>, b: Pick<Player, 'id' | 'sect' | 'npc'> | undefined, what: HarmKind): string | null {
  if (!b || !tongmenSpare(a, b)) return null;
  return HARM_WORD[what];
}

const feudKeepMs = TONGMEN.feudKeepDays * DAY;

function feudN(p: Pick<Player, 'feud'>, sect: string, now: number): number {
  const f = p.feud?.[sect];
  return f && now - f.at < feudKeepMs ? f.n : 0;
}

export function feudNote(winner: Player, loser: Player, now: number): void {
  if (TONGMEN_TUNE.off || winner.npc || loser.npc || !loser.sect || loser.sect === winner.sect) return;
  winner.feud ??= {};
  winner.feud[loser.sect] = { n: Math.min(TONGMEN.feudMax, feudN(winner, loser.sect, now) + 1), at: now };
}

export function feudEdge(x: Pick<Player, 'sect' | 'npc'>, y: Pick<Player, 'feud' | 'npc'>, now: number): number {
  if (TONGMEN_TUNE.off || x.npc || y.npc || !x.sect) return 0;
  return Math.min(TONGMEN.feudCap, TONGMEN.feudStep * feudN(y, x.sect, now));
}

export function rivalEdge(a: Pick<Player, 'sect' | 'npc'>, d: Pick<Player, 'sect' | 'npc'>): number {
  if (TONGMEN_TUNE.off || a.npc || d.npc || !a.sect || !d.sect || a.sect === d.sect) return 0;
  return sectById(a.sect)?.rival === d.sect || sectById(d.sect)?.rival === a.sect ? TONGMEN.rivalEdge : 0;
}

export function feudList(p: Pick<Player, 'feud'>, now: number): { sect: string; name: string; n: number; until: number }[] {
  return Object.entries(p.feud ?? {})
    .filter(([, f]) => now - f.at < feudKeepMs)
    .map(([sect, f]) => ({ sect, name: sectById(sect)?.name ?? sect, n: Math.min(f.n, TONGMEN.feudMax), until: f.at + feudKeepMs }))
    .sort((a, b) => b.n - a.n || b.until - a.until);
}

export const remembers = (o: Pick<Player, 'sect' | 'npc'>, y: Pick<Player, 'feud' | 'npc'>, now: number): boolean => feudEdge(o, y, now) > 0;

export function xuexiKillFine(killer: Player, victim: Player, now: number): GameEvent[] {
  if (!mateOf(killer, victim) || !mateMayHarm(killer.sect)) return [];
  const s = killer.shimen;
  if (!s || s.sect !== killer.sect || s.gong <= 0) return [{ kind: 'tongmen_fine', who: victim.daohao, gong: 0, total: s?.gong ?? 0 }];
  const cut = Math.min(s.gong, Math.max(TONGMEN.xuexiKillFineMin, Math.floor(s.gong * TONGMEN.xuexiKillFineShare)));
  const before = shimenRank(killer);
  s.gong -= cut;
  const after = shimenRank(killer);
  s.news.push({ k: 'fine', gong: cut, at: now, ...(after < before ? { from: before, to: after } : {}) });
  if (s.news.length > 8) s.news.splice(0, s.news.length - 8);
  return [{ kind: 'tongmen_fine', who: victim.daohao, gong: cut, total: s.gong }];
}

function tmOf(p: Player, now: number): NonNullable<Player['tm']> {
  const day = resetDay(now);
  if (!p.tm || p.tm.day !== day) p.tm = { day, qie: 0, qieGot: 0, qieWith: [], zhi: 0, zhiGot: 0, zhiWith: [] };
  return p.tm;
}

export function tongmenLeft(p: Player, now: number): { qie: number; zhi: number } {
  const t = p.tm && p.tm.day === resetDay(now) ? p.tm : null;
  return { qie: Math.max(0, TONGMEN.qieDay - (t?.qie ?? 0)), zhi: Math.max(0, TONGMEN.zhiDay - (t?.zhi ?? 0)) };
}
const todayOf = (p: Player, now: number) => (p.tm && p.tm.day === resetDay(now) ? p.tm : null);

export function qiecuoBlock(p: Player, t: Player | undefined, now: number): string | null {
  if (!t || t.id === p.id || t.needRebirth) return '没有这个人';
  if (!mateOf(p, t)) return '他不是你的同门';
  if (p.stay || awayAt(p, now)) return '你人不在洞府';
  if (statusAt(p, now) !== 'ok') return '你身上带着伤，切磋不了';
  if (statusAt(t, now) !== 'ok') return '他正养着伤，不好相扰';
  if (Math.abs(realmOf(t.level) - realmOf(p.level)) > TONGMEN.qieRealmGap) return '境界差得太远，切磋不成';
  const mine = todayOf(p, now);
  if ((mine?.qie ?? 0) >= TONGMEN.qieDay) return `今天已切磋 ${TONGMEN.qieDay} 回，明早再来`;
  if (mine?.qieWith.includes(t.id)) return '今天已同他切磋过了';
  if ((todayOf(t, now)?.qieGot ?? 0) >= TONGMEN.qieGotDay) return '他今天已被找了几回，让他歇歇';
  return null;
}

export function qiecuo(p: Player, t: Player | undefined, now: number, out: (id: string, e: GameEvent) => void): GameEvent[] {
  const why = qiecuoBlock(p, t, now);
  if (why) throw new Error(why);
  const o = t as Player;
  bank(p, now);
  bank(o, now);
  const pWin = duelWinProb(powerOf(p, now), powerOf(o, now));
  const won = new SeededRng(hashSeed(`${p.id}:qie:${o.id}:${resetDay(now)}`)).nextFloat() < pWin;
  const mine = tmOf(p, now);
  const his = tmOf(o, now);
  mine.qie += 1;
  mine.qieWith.push(o.id);
  his.qieGot += 1;
  const boost = (x: Player) => (1 + catchupZuo(x)) * (x.level < x.maxLevel ? CATCHUP_RATE : 1);
  const evMe: GameEvent[] = [];
  const evHim: GameEvent[] = [];
  const xwMe = grantXiuweiHours(p, (won ? TONGMEN.qieWinHours : TONGMEN.qieLoseHours) / boost(p), now, evMe);
  const xwHim = grantXiuweiHours(o, (won ? TONGMEN.qieLoseHours : TONGMEN.qieWinHours) / boost(o), now, evHim);
  const gong = shimenGainFlat(p, won ? TONGMEN.qieGongWin : TONGMEN.qieGongLose, 'tongmen', now);
  addTrust(o, p.id, TRUST_GAIN.guard);
  out(o.id, { kind: 'tongmen_qiecuo_got', from: p.daohao, won: !won, xiuwei: xwHim });
  for (const e of evHim) out(o.id, e);
  return [{ kind: 'tongmen_qiecuo', with: o.daohao, won, pWin, xiuwei: xwMe, gong: gong.gong }, ...evMe, ...gong.events];
}

export function zhidianTmBlock(p: Player, t: Player | undefined, now: number): string | null {
  if (!t || t.id === p.id || t.needRebirth) return '没有这个人';
  if (!mateOf(p, t)) return '他不是你的同门';
  if (statusAt(p, now) === 'dying') return '你自己伤势垂危，指点不了别人';
  if (shimenRank(p) < shimenRank(t) + TONGMEN.zhiRankGap) return '只能指点地位比你低的同门';
  if ((todayOf(p, now)?.zhi ?? 0) >= TONGMEN.zhiDay) return `今天已指点 ${TONGMEN.zhiDay} 位了，明早再来`;
  if (todayOf(p, now)?.zhiWith.includes(t.id)) return '今天已指点过他了';
  if ((todayOf(t, now)?.zhiGot ?? 0) >= TONGMEN.zhiGotDay) return '他今天已得了几回指点，再多也听不进去了';
  return null;
}

export function zhidianTm(p: Player, t: Player | undefined, now: number, out: (id: string, e: GameEvent) => void): GameEvent[] {
  const why = zhidianTmBlock(p, t, now);
  if (why) throw new Error(why);
  const o = t as Player;
  bank(o, now);
  const mine = tmOf(p, now);
  const his = tmOf(o, now);
  mine.zhi += 1;
  mine.zhiWith.push(o.id);
  his.zhiGot += 1;
  const boost = (1 + catchupZuo(o)) * (o.level < o.maxLevel ? CATCHUP_RATE : 1);
  const evHim: GameEvent[] = [];
  const xw = grantXiuweiHours(o, TONGMEN.zhiHours / boost, now, evHim);
  const gong = shimenGainFlat(p, TONGMEN.zhiGong, 'tongmen', now);
  addTrust(o, p.id, TRUST_GAIN.zhidian);
  out(o.id, { kind: 'tongmen_zhidian_got', from: p.daohao, xiuwei: xw });
  for (const e of evHim) out(o.id, e);
  return [{ kind: 'tongmen_zhidian', to: o.daohao, xiuwei: xw, gong: gong.gong }, ...gong.events];
}

export function matesOf(players: Iterable<Player>, p: Player): Player[] {
  if (!p.sect) return [];
  const rows = [...players].filter((o) => mateOf(p, o) && !o.needRebirth);
  return rows.sort((a, b) => shimenRank(b) - shimenRank(a) || b.level - a.level || a.daohao.localeCompare(b.daohao, 'zh'));
}

export function matesActive(players: Iterable<Player>, p: Player, now: number): number {
  return matesOf(players, p).filter((o) => isActive(o, now)).length;
}
void HOUR;
