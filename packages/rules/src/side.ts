import { BASE_LOOT_TIER, DAILY_RESET_HOUR, DANFANG_HERBS, DAY, HOUR, SIDE, SIDE_TUNE, STORY_FIRST_MIN, STORY_FOE_GEAR, STORY_RETRY_K, realmPower } from './config.ts';
import { duelWinProb, powerOf } from './combat.ts';
import { BREW_IDS, fangKnown, fangOf, zhuyaoOf } from './dan.ts';
import { danfangStock } from './danfang.ts';
import { ITEMS, type Item, SIDE_TEXT, STORY_ONLY_GONGFA, type SideRaw, item } from './content.ts';
import type { GameEvent } from './events.ts';
import { rollItem } from './mijing.ts';
import { type Player, activeGongfa, addItem, effectiveLoadout, levelName, realmOf, removeItem, statusAt } from './player.ts';
import { SeededRng, chance, hashSeed, pick } from './rng.ts';
import { addDays, atJst, resetDay } from './time.ts';
import { hasFeature } from './zhuxian.ts';
import { nextFields, oddsWord } from './zhufight.ts';

export interface SideHist {
  line: string;
  step: string;
  day: string;
}

export interface SideGot {
  cat: 'lingshi' | 'fang' | 'zhuyao' | 'fabao' | 'gongfa' | 'banlv' | 'chenghao' | 'jiu';

  text?: string;

  n?: number;

  id?: string;
  name?: string;
  icon?: string;
  tier?: number;

  real?: string;
}

export interface SideTail {
  k: number;
  line: string;
  lineName: string;
  step: string;
  stepName: string;

  n: number;
  of: number;

  lines: string[];

  intro?: { img: string; lines: string[] }[];
  mark?: string;
  got: SideGot[];

  later?: boolean;

  laterText?: string[];

  end?: { account: string; got: SideGot[]; marks: string[];  from?: string };
}
export interface SideState {

  line?: string;

  step: number;

  day: string;

  lineDay: string;

  at?: number;

  lineAt?: number;

  done: string[];

  picks: Record<string, string>;

  seen?: string;

  lost: Record<string, number>;

  carry: Record<string, number>;
  hist: SideHist[];
  tail: SideTail[];
  tailK: number;
  banlv: { id: string; name: string; line: string }[];
  titles: string[];
  jiu: { line: string; text: string }[];

  accounts: { line: string; name: string; account: string; day: string }[];
}

const LINES = new Map<string, SideRaw>(SIDE_TEXT.lines.map((l) => [l.id as string, l]));
export const sideLine = (id: string): SideRaw | undefined => LINES.get(id);

export const sideOrder = (): SideRaw[] => SIDE_TEXT.order.map((id) => LINES.get(id)).filter((x): x is SideRaw => !!x);
const stepsOf = (line: SideRaw): SideRaw[] => line.steps as SideRaw[];

function textOf(st: SideRaw, key: string, picks: Record<string, string>): unknown {
  const by = st.by;
  if (typeof by === 'string') {
    const c = picks[by];
    if (c !== undefined && st[`${key}_${c}`] !== undefined) return st[`${key}_${c}`];
  }
  return st[key];
}
const BLANK = 'st_blank';
interface Page {
  img: string;
  lines: string[];
}

export function sideIntro(st: SideRaw, picks: Record<string, string>): Page[] {
  const raw = (textOf(st, 'intro', picks) ?? []) as { lines: string[]; img?: string }[];
  const pages: Page[] = raw.map((pg) => ({ img: pg.img ?? BLANK, lines: pg.lines }));
  const echo = (st.echo ?? {}) as Record<string, Record<string, string[]>>;
  const at = (st.echo_at ?? {}) as Record<string, number>;
  const adds: { pos: number; lines: string[] }[] = [];
  for (const [sid, m] of Object.entries(echo)) {
    const c = picks[sid];
    if (c === undefined || !Object.hasOwn(m, c)) continue;
    adds.push({ pos: Math.max(1, Math.min(pages.length, Math.floor(at[sid] ?? 1))), lines: m[c] as string[] });
  }
  if (!pages.length || !adds.length) return pages;
  return pages.flatMap((pg, i) => [pg, ...adds.filter((a) => a.pos === i + 1).map((a) => ({ img: pg.img, lines: a.lines }))]);
}

export function sidePicksOf(st: SideRaw, picks: Record<string, string>): Record<string, { label: string; after: string[]; mark?: string; reward?: Record<string, unknown> }> | undefined {
  return textOf(st, 'picks', picks) as never;
}

export function sideRewardOf(line: SideRaw, picks: Record<string, string>): Record<string, unknown> {
  const r = (line.reward ?? {}) as Record<string, unknown>;
  if (typeof r.by === 'string') {
    const c = picks[r.by];
    return ((c !== undefined ? r[c] : undefined) ?? {}) as Record<string, unknown>;
  }
  return r;
}

export function sideAccountOf(line: SideRaw, picks: Record<string, string>): string {
  const r = (line.reward ?? {}) as Record<string, unknown>;
  const c = typeof r.by === 'string' ? picks[r.by] : undefined;
  return String((c !== undefined ? line[`account_${c}`] : undefined) ?? line.account ?? '');
}

export function sideFoeName(st: SideRaw, picks: Record<string, string>): string {
  const g = st.goal as Record<string, string>;
  const by = st.by as string | undefined;
  const c = by ? picks[by] : undefined;
  return (c !== undefined ? ((st[`foe_${c}`] as string | undefined) ?? g[`foe_${c}`]) : undefined) ?? g.foe ?? '拦路的人';
}

export function sideTip(st: SideRaw, p?: Player): string {
  const g = st.goal as Record<string, string>;
  switch (g.kind) {
    case 'youli':
      return p && hasFeature(p, 'mijing') ? '点底下「历练」，进「游历」，挑最短的一趟，回来就算。' : '点底下「游历」，挑最短的一趟，回来就算。';
    case 'mijing':
      return '点底下「历练」，进「秘境」那一张，进去走一趟，到点出来。';
    case 'danfang':
      return '点上头「去丹房」，开那张写着「支线：炼这一炉」的卡。';
    case 'give':
      return `点上头「送」，把${g.item}交给${g.to}。`;
    case 'fight':
      return '点上头「去斗法」，迎上去。';
    case 'pick':
      return '点上头「定夺」，看完这一段，选一个法子。';
    default:
      return '点上头「看这一段」，看完就算。';
  }
}

export function sidePlaceOf(st: SideRaw): string {
  const own = (st.place ?? (st.goal as { place?: string }).place) as string | undefined;
  if (own) return own;
  const todo = String(st.todo ?? '');

  const m = /[去往赴到至入进下]([^采探访寻找取看买卖送替随]{1,4})(?:[采探访寻找取看]|$)/.exec(todo) ?? /探(\S{1,4})$/.exec(todo);
  return m?.[1] ?? String(st.name ?? '');
}

function sideDoor(p: Player, now: number, kind: 'mijing' | 'youli'): { place: string; step: string; line: string; boss?: string } | null {
  if (!p.side?.line) return null;
  const r = readyStep(p, now);
  if (!r || (r.st.goal as { kind: string }).kind !== kind) return null;

  const boss = (r.st.boss ?? (r.st.goal as { boss?: string }).boss) as string | undefined;
  return { place: sidePlaceOf(r.st), step: r.st.id as string, line: r.line.name as string, ...(boss ? { boss } : {}) };
}
export const sideMijingDoor = (p: Player, now: number) => sideDoor(p, now, 'mijing');

export const sideYouliDoor = (p: Player, now: number) => sideDoor(p, now, 'youli');

export const sideOf = (p: Player): SideState => {
  p.side ??= { step: 0, day: '', lineDay: '', done: [], picks: {}, lost: {}, carry: {}, hist: [], tail: [], tailK: 0, banlv: [], titles: [], jiu: [], accounts: [] };

  p.side.tail ??= [];
  p.side.tailK ??= 0;
  p.side.lost ??= {};
  p.side.carry ??= {};
  return p.side;
};

export function sideEligible(p: Player): boolean {
  if (SIDE_TUNE.off || p.npc || p.needRebirth) return false;
  if (p.level < SIDE.minLevel) return false;
  if (p.zhu && !p.zhu.old && !p.sect) return false;
  return hasFeature(p, 'youli') && hasFeature(p, 'mijing') && hasFeature(p, 'danfang');
}
export type SideState4 = 'off' | 'offer' | 'ready' | 'rest' | 'wait' | 'none';
export interface SideStatus {
  state: SideState4;
  line?: SideRaw;

  idx?: number;

  daysLeft?: number;

  readyAt?: number;

  lastName?: string;
}

export function sideStepReadyAt(s: SideState | undefined): number | null {
  if (!s) return null;
  if (SIDE_TUNE.oneDay) return s.day ? atJst(addDays(s.day, 1), DAILY_RESET_HOUR) : null;
  if (typeof s.at === 'number') return s.at + SIDE.stepGapMs;
  return s.day ? atJst(s.day, DAILY_RESET_HOUR) + SIDE.stepGapMs : null;
}

export function sideLineReadyAt(s: SideState | undefined): number | null {
  if (!s) return null;
  if (SIDE_TUNE.oneDay) return s.lineDay ? atJst(addDays(s.lineDay, SIDE.gapDays), DAILY_RESET_HOUR) : null;
  if (typeof s.lineAt === 'number') return s.lineAt + SIDE.stepGapMs;
  return s.lineDay ? atJst(s.lineDay, DAILY_RESET_HOUR) + SIDE.stepGapMs : null;
}
const JST = 9 * HOUR;
const SHICHEN = '子丑寅卯辰巳午未申酉戌亥';

export function sideWhen(ms: number, now: number): string {
  const KE = 15 * 60_000;
  const local = ms + JST;
  const SH = 2 * HOUR;

  const shift = local + HOUR;
  let start = Math.floor(shift / SH) * SH;
  let k = Math.ceil((shift - start) / KE);
  if (k >= 8) {
    start += SH;
    k = 0;
  }
  const at = start + k * KE - HOUR;
  const day = (t: number) => Math.floor(t / DAY);
  const diff = day(at) - day(now + JST);
  const w = diff <= 0 ? '今日' : diff === 1 ? '明日' : diff === 2 ? '后日' : `${diff} 日后`;
  const name = SHICHEN[Math.floor((start / SH) % 12 + 12) % 12];
  const KE_CN = ['', '一', '二', '三', '四', '五', '六', '七'];
  return `${w}${name}时${k === 0 ? '一到' : `${KE_CN[k]}刻后`}`;
}
export function sideStatus(p: Player, now: number): SideStatus {
  if (!sideEligible(p)) return { state: 'off' };
  const s = p.side;
  const today = resetDay(now);
  if (s?.line) {
    const line = LINES.get(s.line);
    if (!line) return { state: 'off' };
    const idx = Math.min(s.step, stepsOf(line).length - 1);
    const at = sideStepReadyAt(s);
    if (at !== null && now < at) return { state: 'rest', line, idx, daysLeft: 1, readyAt: at };
    return { state: 'ready', line, idx };
  }
  const next = sideOrder().find((l) => !(s?.done ?? []).includes(l.id as string));
  if (!next) return { state: 'none' };
  const lineAt = sideLineReadyAt(s);
  if (lineAt !== null && now < lineAt) {
    const left = Math.max(1, Math.round((Date.parse(`${resetDay(lineAt)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000));
    const last = LINES.get(s?.done[s.done.length - 1] ?? '');
    return { state: 'wait', line: next, daysLeft: left, readyAt: lineAt, ...(last ? { lastName: last.name as string } : {}) };
  }

  const lv = Math.max(SIDE.minLevel, ((next.open as { level?: number } | undefined)?.level ?? 0));
  if (p.level < lv) return { state: 'off' };
  return { state: 'offer', line: next };
}

function readyStep(p: Player, now: number): { line: SideRaw; st: SideRaw; idx: number } | null {
  const t = sideStatus(p, now);
  if (t.state !== 'ready' || !t.line || t.idx === undefined) return null;
  return { line: t.line, st: stepsOf(t.line)[t.idx] as SideRaw, idx: t.idx };
}
function need(p: Player, now: number, kind: string): { line: SideRaw; st: SideRaw; idx: number; s: SideState } {
  const t = sideStatus(p, now);
  if (t.state === 'rest') throw new Error(`上一步刚走过，下一步${sideWhen(t.readyAt as number, now)}可续`);
  const r = readyStep(p, now);
  if (!r) throw new Error('眼下没有这桩事');
  if ((r.st.goal as { kind: string }).kind !== kind) throw new Error('眼下这一步不是这样做的');
  const s = sideOf(p);

  if (kind !== 'give' && s.seen !== r.st.id) throw new Error('先把这一段看完');
  return { ...r, s };
}
const busy = (p: Player, now: number): string | null => {
  if (p.needRebirth) return '尚未转世';
  if (p.stay) return '人在秘境里，出来再说';
  if (p.youli) return '在外游历，回来再说';
  if (statusAt(p, now) === 'dying') return '重伤濒死，动不了手';
  return null;
};

const gameItem = (name: string): Item | undefined => [...ITEMS.values()].find((x) => x.name === name);
const tierNow = (p: Player): number => Math.max(0, Math.min(5, (BASE_LOOT_TIER[realmOf(p.level)] as number) + SIDE.gearTierPlus));
const IT = (id: string) => {
  const it = item(id);
  return { id, name: it.name, icon: it.icon, tier: it.tier };
};

function pickFang(p: Player, rng: SeededRng): string | null {
  const tier = BASE_LOOT_TIER[realmOf(p.level)] as number;
  const ids = BREW_IDS.filter((id) => !id.startsWith('dan_guan_') && Math.abs(item(id).tier - tier) <= 1 && !fangKnown(p, id) && (p.inv[fangOf(id) as string] ?? 0) < 1).map((id) => fangOf(id) as string);
  return ids.length ? pick(rng, ids) : null;
}

function pickGear(p: Player, cat: 'fabao' | 'gongfa', rng: SeededRng): string | null {
  const tier = tierNow(p);
  const qi = activeGongfa(p).qi;
  for (let i = 0; i < 24; i++) {
    const id = rollItem(p.level, tier, rng, cat, qi);
    if ((p.inv[id] ?? 0) > 0 || p.loadout.includes(id) || p.gongfa === id || STORY_ONLY_GONGFA.has(id)) continue;
    if (ITEMS.get(id)?.cat !== cat) continue;
    return id;
  }
  return null;
}

const roleName = (t: string): string => {
  const head = (t.split('，')[0] as string).trim() || t;
  return head.replace(/^(那个|那位|一个|一位|那)/, '') || head;
};
const quoted = (t: string): string => /「([^」]+)」/.exec(t)?.[1] ?? t;

function grant(p: Player, r: Record<string, unknown> | undefined, line: string, rng: SeededRng): SideGot[] {
  const out: SideGot[] = [];
  if (!r) return out;
  const s = sideOf(p);
  const zhu = (text: string): SideGot => {
    const id = zhuyaoOf(tierNow(p));
    addItem(p, id, 1);
    return { cat: 'zhuyao', text, ...IT(id) };
  };
  for (const cat of ['lingshi', 'fang', 'zhuyao', 'fabao', 'gongfa', 'banlv', 'chenghao', 'jiu']) {
    const v = r[cat];
    if (v === undefined || v === null) continue;
    if (cat === 'lingshi') {
      const n = Math.floor(Number(v));
      p.lingshi += n;
      out.push({ cat: 'lingshi', n });
    } else if (cat === 'zhuyao') out.push(zhu(String(v)));
    else if (cat === 'fang') {
      const f = pickFang(p, rng);
      if (!f) out.push(zhu(String(v)));
      else {
        addItem(p, f, 1);
        out.push({ cat: 'fang', text: String(v), ...IT(f) });
      }
    } else if (cat === 'fabao' || cat === 'gongfa') {
      const id = pickGear(p, cat, rng);
      if (!id) out.push(zhu(String(v)));
      else {
        addItem(p, id, 1);
        const it = IT(id);
        out.push({ cat, text: String(v), ...it, real: `原来是：${cat === 'gongfa' ? `《${it.name}》` : it.name}` });
      }
    } else if (cat === 'banlv') {
      const name = roleName(String(v));
      if (!s.banlv.some((b) => b.id === `side:${line}`)) s.banlv.push({ id: `side:${line}`, name, line });
      out.push({ cat: 'banlv', text: String(v), name });
    } else if (cat === 'chenghao') {
      const name = quoted(String(v));
      if (!s.titles.includes(name)) s.titles.push(name);
      out.push({ cat: 'chenghao', text: String(v), name });
    } else if (cat === 'jiu') {
      s.jiu.push({ line, text: String(v) });
      out.push({ cat: 'jiu', text: String(v) });
    }
  }
  return out;
}

function laterTextOf(r: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const cat of ['lingshi', 'fang', 'zhuyao', 'fabao', 'gongfa', 'banlv', 'chenghao', 'jiu']) {
    const v = r[cat];
    if (v === undefined || v === null) continue;
    out.push(cat === 'lingshi' ? `灵石 ${Math.floor(Number(v))}` : cat === 'banlv' ? `同行：${roleName(String(v))}` : cat === 'chenghao' ? `称号：${quoted(String(v))}` : String(v));
  }
  return out;
}

function tailPush(p: Player, t: Omit<SideTail, 'k'>): SideTail {
  const s = sideOf(p);
  const e = { ...t, k: ++s.tailK };
  s.tail.push(e);
  if (s.tail.length > 8) s.tail.shift();
  return e;
}

function finish(p: Player, line: SideRaw, idx: number, now: number, lines: string[], mark: string | undefined, stepReward: Record<string, unknown> | undefined, late?: Page[]): GameEvent[] {
  const s = sideOf(p);
  const sts = stepsOf(line);
  const st = sts[idx] as SideRaw;
  const rng = new SeededRng(hashSeed(`${p.id}:side:${st.id}:${now}`));
  const got = grant(p, stepReward, line.id as string, rng);
  const nx = sts[idx + 1];

  if (nx && (nx.goal as { kind: string }).kind === 'give') {
    const nm = (nx.goal as { item: string }).item;
    if (!gameItem(nm)) s.carry[nm] = (s.carry[nm] ?? 0) + 1;
  }
  const today = resetDay(now);
  s.hist.push({ line: line.id as string, step: st.id as string, day: today });
  s.day = today;
  s.at = now;
  s.step = idx + 1;
  delete s.seen;
  const base = { line: line.id as string, lineName: line.name as string, step: st.id as string, stepName: st.name as string, n: idx + 1, of: sts.length, lines, ...(late?.length ? { intro: late } : {}), ...(mark ? { mark } : {}), got, ...(idx + 1 < sts.length && Object.keys(sideRewardOf(line, s.picks)).length ? { later: true, laterText: laterTextOf(sideRewardOf(line, s.picks)) } : {}) };
  const ev: GameEvent[] = [];
  let end: SideTail['end'];
  if (idx + 1 >= sts.length) {

    const lineGot = grant(p, sideRewardOf(line, s.picks), line.id as string, rng);
    const account = sideAccountOf(line, s.picks);
    const marks = sts.flatMap((x) => {
      const c = s.picks[x.id as string];
      if ((x.goal as { kind: string }).kind === 'pick') return [sidePicksOf(x, s.picks)?.[c ?? '']?.mark].filter((m): m is string => !!m);
      return s.hist.some((h) => h.step === x.id) ? [textOf(x, 'mark_win', s.picks)].filter((m): m is string => typeof m === 'string') : [];
    });
    const byId = (line.reward as { by?: string } | undefined)?.by;
    const from = byId ? (sts.find((x) => x.id === byId)?.name as string | undefined) : undefined;
    end = { account, got: lineGot, marks, ...(from ? { from } : {}) };
    s.done.push(line.id as string);
    s.accounts.push({ line: line.id as string, name: line.name as string, account, day: today });
    s.lineDay = today;
    s.lineAt = now;
    delete s.line;
    s.step = 0;
  }
  const t = tailPush(p, { ...base, ...(end ? { end } : {}) });
  ev.push({ kind: 'side_done', ...t });
  return ev;
}

export function sideAccept(p: Player, now: number): GameEvent[] {
  const t = sideStatus(p, now);
  if (t.state !== 'offer' || !t.line) throw new Error(t.state === 'wait' ? '新的一桩还没到，隔些日子' : '眼下没有可接的');
  const s = sideOf(p);
  s.line = t.line.id as string;
  s.step = 0;
  s.day = '';
  delete s.at;
  delete s.seen;
  return [{ kind: 'side_start', line: s.line, name: t.line.name }];
}

export function sideSeen(p: Player, now: number, id: string): GameEvent[] {
  const r = readyStep(p, now);
  if (!r || r.st.id !== id) return [];
  sideOf(p).seen = id;
  return [];
}

export function sideTrack(p: Player, ev: GameEvent[], now: number): GameEvent[] {
  if (!ev.length || !p.side?.line) return [];
  const r = readyStep(p, now);
  if (!r) return [];
  const k = (r.st.goal as { kind: string }).kind;
  const hit = k === 'youli' ? ev.some((e) => e.kind === 'youli_back') : k === 'mijing' ? ev.some((e) => e.kind === 'mijing_result') : false;
  if (!hit) return [];
  const s = sideOf(p);

  const late = s.seen === r.st.id ? undefined : sideIntro(r.st, s.picks);
  return finish(p, r.line, r.idx, now, (textOf(r.st, 'done', s.picks) as string[]) ?? [], undefined, r.st.reward as Record<string, unknown> | undefined, late);
}

export function sidePick(p: Player, now: number, id: string, choice: string): GameEvent[] {
  const { line, st, idx, s } = need(p, now, 'pick');
  if (st.id !== id) throw new Error('眼下没有这桩事');
  const pk = sidePicksOf(st, s.picks);
  if (!pk || !Object.hasOwn(pk, choice)) throw new Error('没有这个选法');
  const c = pk[choice] as NonNullable<typeof pk>[string];
  s.picks[st.id as string] = choice;
  return finish(p, line, idx, now, c.after, c.mark, { ...(c.reward ?? {}), ...((st.reward as Record<string, unknown> | undefined) ?? {}) });
}

export function sideNote(p: Player, now: number): GameEvent[] {
  const { line, st, idx, s } = need(p, now, 'story');
  return finish(p, line, idx, now, (textOf(st, 'done', s.picks) as string[]) ?? [], undefined, st.reward as Record<string, unknown> | undefined);
}

export interface SideGive {
  to: string;
  item: string;
  have: boolean;

  where: string;
}
export function sideGiveInfo(p: Player, st: SideRaw): SideGive {
  const g = st.goal as { to: string; item: string };
  const gi = gameItem(g.item);
  const have = gi ? (p.inv[gi.id] ?? 0) > 0 : (p.side?.carry[g.item] ?? 0) > 0;
  const where = gi ? (gi.cat === 'cao' ? '游历、秘境里采得到，坊市里也有卖' : '坊市里买，或到秘境里寻') : '这是这一桩前头给你的，该一直带在身上';
  return { to: g.to, item: g.item, have, where };
}
export function sideGive(p: Player, now: number): GameEvent[] {
  const { line, st, idx, s } = need(p, now, 'give');
  const info = sideGiveInfo(p, st);
  if (!info.have) throw new Error(`身上没有${info.item}：${info.where}`);
  const gi = gameItem(info.item);
  if (gi) removeItem(p, gi.id, 1);
  else {
    s.carry[info.item] = (s.carry[info.item] ?? 1) - 1;
    if ((s.carry[info.item] ?? 0) <= 0) delete s.carry[info.item];
  }

  const later = stepsOf(line).slice(idx + 1).some((x) => (x.goal as { stuff?: string }).stuff?.includes(info.item));
  if (later && !gi) s.carry[info.item] = (s.carry[info.item] ?? 0) + 1;

  const scene = s.seen === st.id ? undefined : sideIntro(st, s.picks);
  return finish(p, line, idx, now, (textOf(st, 'done', s.picks) as string[]) ?? [], undefined, st.reward as Record<string, unknown> | undefined, scene);
}

export interface SideBrew {
  what: string;
  stuff: string;
  need: number;
  have: number;

  carried: string[];
  no: string | null;
}
export function sideBrewInfo(p: Player, now: number): SideBrew | null {
  const r = readyStep(p, now);
  if (!r || (r.st.goal as { kind: string }).kind !== 'danfang') return null;
  const g = r.st.goal as { what: string; stuff: string };
  const s = sideOf(p);
  const carried = Object.keys(s.carry).filter((k) => (s.carry[k] ?? 0) > 0 && g.stuff.includes(k));
  const herbs = danfangStock(p).reduce((a, x) => a + x.n, 0);
  const need = Math.max(0, DANFANG_HERBS - carried.length);
  const no = s.seen !== r.st.id ? '先把这一段看完' : busy(p, now) ?? (herbs < need ? `草药还差 ${need - herbs} 株（游历带得回，坊市也有卖）` : null);
  return { what: g.what, stuff: g.stuff, need, have: herbs, carried, no };
}
export function sideBrew(p: Player, now: number): GameEvent[] {
  const { line, st, idx, s } = need(p, now, 'danfang');
  const info = sideBrewInfo(p, now) as SideBrew;
  if (info.no) throw new Error(info.no);
  for (const k of info.carried) {
    s.carry[k] = (s.carry[k] ?? 1) - 1;
    if ((s.carry[k] ?? 0) <= 0) delete s.carry[k];
  }
  const ids = danfangStock(p).flatMap((x) => x.ids).slice(0, info.need);
  for (const id of ids) removeItem(p, id, 1);
  const ev = finish(p, line, idx, now, (textOf(st, 'done', s.picks) as string[]) ?? [], undefined, st.reward as Record<string, unknown> | undefined);
  return [{ kind: 'side_brew', what: info.what, used: ids, carried: info.carried }, ...ev];
}

const clampP = (x: number): number => Math.max(0.12, Math.min(0.92, x));

const LOSE_SURE = 2;
interface FightPrep {
  mine: ReturnType<typeof powerOf>;
  pow: { power: number; yun: number };
  lost: number;
  sure: boolean;
  pWin: number;
}
function fightPrep(p: Player, st: SideRaw, now: number): FightPrep {
  const s = sideOf(p);
  const lost = s.lost[st.id as string] ?? 0;
  const mine = powerOf(p, now);
  const base = realmPower(p.level) * (1 + STORY_FOE_GEAR) * SIDE.foeK;

  const odds = (f: number) => clampP(duelWinProb(mine, { power: base * f, yun: 0 }));
  let f = 1;
  if (odds(1) < STORY_FIRST_MIN) {
    let lo = 0.02;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (odds(mid) >= STORY_FIRST_MIN) lo = mid;
      else hi = mid;
    }
    f = lo;
  }
  const pow = { power: base * f * Math.pow(STORY_RETRY_K, lost), yun: 0 };
  const sure = lost >= LOSE_SURE;
  return { mine, pow, lost, sure, pWin: sure ? 1 : clampP(duelWinProb(mine, pow)) };
}

export function sideFightBlock(p: Player, now: number): string | null {
  const r = readyStep(p, now);
  if (!r || (r.st.goal as { kind: string }).kind !== 'fight') return '眼下没有这桩事';
  if (sideOf(p).seen !== r.st.id) return '先把这一段看完';
  return busy(p, now);
}

export function sideFightOdds(p: Player, now: number): { pWin: number; word: string; lost: number; foe: string } | null {
  const r = readyStep(p, now);
  if (!r || (r.st.goal as { kind: string }).kind !== 'fight') return null;
  const pr = fightPrep(p, r.st, now);
  return { pWin: pr.pWin, word: oddsWord(pr.sure ? 1 : pr.pWin), lost: pr.lost, foe: sideFoeName(r.st, sideOf(p).picks) };
}

export function sideFight(p: Player, now: number): GameEvent[] {
  const why = sideFightBlock(p, now);
  if (why) throw new Error(why);
  const { line, st, idx } = readyStep(p, now) as NonNullable<ReturnType<typeof readyStep>>;
  const s = sideOf(p);
  const pr = fightPrep(p, st, now);
  const rng = new SeededRng(hashSeed(`${p.id}:sidefight:${st.id}:${pr.lost}:${now}`));
  const won = pr.sure || chance(rng, pr.pWin);
  const foe = sideFoeName(st, s.picks);
  const g = activeGongfa(p);
  const gear = [...new Set([...effectiveLoadout(p).slice(0, 3), g.id])].map((x) => ITEMS.get(x)?.icon).filter((x): x is string => !!x);
  const duel = {
    kind: 'side_duel',
    won,
    pWin: pr.pWin,
    step: st.id,
    lost: pr.lost,
    sure: pr.sure,
    foe: { name: foe, sub: levelName(p.level), head: 'st_scroll', qi: 'qing', real: false },
    me: { name: p.daohao, sub: levelName(p.level), head: `por_${p.xingxiang}`, qi: g.qi ?? 'qing', gear },
  } as GameEvent;
  if (!won) {
    s.lost[st.id as string] = pr.lost + 1;
    const nx = fightPrep(p, st, now);
    return [{ ...duel, lines: (st.lose as string[]) ?? [], left: Math.max(0, LOSE_SURE - pr.lost - 1), ...nextFields(pr.pWin, nx.sure ? 1 : nx.pWin, null, pr.lost + 1) }];
  }
  delete s.lost[st.id as string];
  const mark = textOf(st, 'mark_win', s.picks) as string | undefined;
  return [duel, ...finish(p, line, idx, now, (textOf(st, 'win', s.picks) as string[]) ?? [], mark, st.reward as Record<string, unknown> | undefined)];
}

export function sideAck(p: Player, k: number): void {
  const s = p.side;
  if (!s) return;
  s.tail = s.tail.filter((t) => t.k !== k);
}

export function sideStories(p: Player): { line: string; lineName: string; step: string; name: string; pages: Page[] }[] {
  const s = p.side;
  if (!s) return [];
  return s.hist.flatMap((h) => {
    const line = LINES.get(h.line);
    const st = line ? stepsOf(line).find((x) => x.id === h.step) : undefined;
    if (!line || !st) return [];
    const pages = sideIntro(st, s.picks);
    const k = (st.goal as { kind: string }).kind;
    const c = s.picks[st.id as string];
    const after = k === 'pick' ? (sidePicksOf(st, s.picks)?.[c ?? '']?.after ?? []) : ((textOf(st, k === 'fight' ? 'win' : 'done', s.picks) as string[] | undefined) ?? []);
    return [{ line: line.id as string, lineName: line.name as string, step: st.id as string, name: st.name as string, pages: after.length ? [...pages, { img: BLANK, lines: after }] : pages }];
  });
}

export const sideMates = (p: Player): { id: string; name: string }[] => (p.side?.banlv ?? []).map((b) => ({ id: b.id, name: b.name }));

export const grantGot = grant;
