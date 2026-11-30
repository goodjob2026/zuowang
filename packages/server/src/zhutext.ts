import { CH1_CARD, type ChapterCard, type GameEvent, ITEMS, MO_JIE_PENALTY, type Player, SECT_BOON, SECT_CHAPTERS, SECT_TEXT, ZHUJI_COMMON, ZHU_AHEAD, ZHU_IMG_FALLBACK, XUAN_CARDS, ZHU_TEXT, type ZhuPage, type ZhuText, activeGongfa, effectiveLoadout, levelName, sectById, sectOf, sideOfShane, varyChoice, zhuSeq, goalOf, zhuView, chapterLast, hasFeature } from '@zuowang/rules';

type Pages = ZhuPage[];

const sideOf = (p: Player) => sectOf(p)?.side ?? sideOfShane(p.shane);

const textSect = (p: Player): string => p.sect ?? p.expel?.sect ?? '';

export function textOf(_p: Player, id: string): ZhuText | undefined {
  return ZHU_TEXT[id] ?? placeholderOf(_p, id);
}

export const NO_STORY_YET = '这一段戏还没写。';
const PLACEHOLDERS = new Map<string, ZhuText>();
function placeholderOf(p: Player, id: string): ZhuText | undefined {
  const hit = PLACEHOLDERS.get(id);
  if (hit) return hit;
  const st = zhuSeq(p).find((x) => x.id === id);
  if (!st || st.chapter !== 4) return undefined;
  const g = st.goal.kind === 'vary' ? Object.values(st.goal.map)[0] : st.goal;
  const lines = [NO_STORY_YET];
  const t: ZhuText = {
    placeholder: true,
    name: `金丹·${id.replace(/^.*_/, '')}`,
    todo: NO_STORY_YET,
    tip: NO_STORY_YET,
    intro: [{ img: 'st_blank', lines }],
    done: lines,
    win: lines,
    lose: lines,
    mark_win: NO_STORY_YET,
    ...(g?.kind === 'pick' || st.picks ? { picks: Object.fromEntries(Object.keys(st.picks ?? {}).map((c) => [c, { label: c, after: lines }])) } : {}),
  };
  PLACEHOLDERS.set(id, t);
  return t;
}

function byChoice(p: Player, id: string, t: ZhuText): string | undefined {
  if (typeof t.by !== 'string') return undefined;
  const c = p.zhu?.picks[t.by];
  if (c !== undefined) return c;
  const s = zhuSeq(p).find((x) => x.id === id);
  return (s ? varyChoice(p, s) : null) ?? undefined;
}
function textKey(p: Player, id: string, t: ZhuText, key: string): unknown {
  if (typeof t.by === 'string') {
    const c = byChoice(p, id, t);
    return (c !== undefined ? t[`${key}_${c}`] : undefined) ?? t[key];
  }
  return t[key] ?? t[`${key}_${sideOf(p)}`];
}
type PickDef = { label: string; after: string[]; after_none?: string[]; mark?: string };

function picksOfText(p: Player, id: string, t: ZhuText): Record<string, PickDef> | undefined {
  return textKey(p, id, t, 'picks') as Record<string, PickDef> | undefined;
}

const IMG_F = new Set(['st_gate', 'st_benming']);

const GEN = /\{([^{}|]+)\|([^{}|]+)\}/g;

export const fillText = <T>(p: Player, x: T): T => fill(p, x);
function fill<T>(p: Player, x: T, sect?: string): T {
  const s = sectById(sect ?? textSect(p));
  const rep = (t: string) =>
    t
      .replace(GEN, (_m, a: string, b: string) => (p.gender === 'f' ? b : a))
      .replaceAll('{sect}', s?.name ?? '宗门')
      .replaceAll('{master}', s?.master ?? '师父')
      .replaceAll('{rival}', (s && sectById(s.rival)?.name) || '对头');
  const img = (y: string) => {
    const id = s?.id ?? 'qingyun';
    const v = y === 'st_sect' ? `st_sect_${id}` : y === 'st_men_a' || y === 'st_men_b' ? `st_men_${id}_${y.slice(-1)}` : y;

    return ZHU_IMG_FALLBACK[v] ?? (p.gender === 'f' && IMG_F.has(v) ? `${v}_f` : v);
  };
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return rep(v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, y] of Object.entries(v)) o[k] = k === 'img' && typeof y === 'string' ? img(y) : walk(y);
      return o;
    }
    return v;
  };
  return walk(x) as T;
}

function echoesOf(p: Player, t: ZhuText): { where: 'intro' | 'coda'; pos: number; lines: string[] }[] {
  const echo = (t.echo ?? t[`echo_${sideOf(p)}`]) as Record<string, Record<string, string[]>> | undefined;
  if (!echo) return [];
  const at = (t.echo_at ?? {}) as Record<string, number | string>;
  const out: { where: 'intro' | 'coda'; pos: number; lines: string[] }[] = [];
  for (const [step, m] of Object.entries(echo)) {
    const c = p.zhu?.picks[step];
    if (!c || !Object.hasOwn(m, c)) continue;
    const a = at[step];
    const cm = typeof a === 'string' ? /^coda:(\d+)$/.exec(a) : null;
    out.push(cm ? { where: 'coda', pos: Number(cm[1]), lines: m[c] as string[] } : { where: 'intro', pos: typeof a === 'number' ? Math.floor(a) : 1, lines: m[c] as string[] });
  }
  return out;
}

function withEchoes(pages: Pages, adds: { pos: number; lines: string[] }[]): Pages {
  if (!pages.length || !adds.length) return pages;
  const at = (a: { pos: number }) => Math.max(1, Math.min(pages.length, a.pos));
  return pages.flatMap((pg, i) => [pg, ...adds.filter((x) => at(x) === i + 1).map((x) => ({ img: pg.img, lines: x.lines }))]);
}

function introOf(p: Player, id: string, t: ZhuText): Pages {
  const pages = (textKey(p, id, t, 'intro') ?? []) as Pages;
  return withEchoes(pages, echoesOf(p, t).filter((e) => e.where === 'intro'));
}

function codaOf(p: Player, id: string, t: ZhuText): Pages {
  const raw = textKey(p, id, t, 'coda') as (ZhuPage | string)[] | undefined;
  if (!raw?.length) return [];
  const lastImg = (textKey(p, id, t, 'intro') as Pages | undefined)?.at(-1)?.img ?? 'st_scroll';
  const pages: Pages = raw.every((x) => typeof x === 'string') ? [{ img: lastImg, lines: raw as string[] }] : (raw as ZhuPage[]);
  return withEchoes(pages, echoesOf(p, t).filter((e) => e.where === 'coda'));
}
const CHAPTER = ['序章', '第一章', '第二章', '第三章', '第四章'];

function cardOf(p: Player, chapter: number): ChapterCard | null {
  if (chapter === 1) return CH1_CARD;
  return SECT_CHAPTERS[p.sect ?? '']?.[String(chapter)] ?? null;
}

function chapterGoalOf(p: Player, chapter: number, stepId: string): string | null {
  const card = cardOf(p, chapter);
  if (!card) return null;
  let goal = card.goal ?? null;
  for (const s of zhuSeq(p)) {
    if (s.chapter !== chapter) continue;
    if (card.goals && Object.hasOwn(card.goals, s.id)) goal = card.goals[s.id] as string;
    if (s.id === stepId) break;
  }
  return goal;
}

const chapterSub = (p: Player, chapter: number, id: string): string => cardOf(p, chapter)?.name ?? (chapter === 2 && id === 'c2_xuanzong' ? '入宗' : chapter === 2 ? '入门' : chapter === 3 ? '筑基之后' : chapter === 4 ? '金丹之后' : '');
const CHAPTER_SUB_DEFAULT = '';

function todoOf(p: Player, id: string, t: ZhuText): string {
  return textKey(p, id, t, 'todo') as string;
}

const skippedFor = (p: Player, s: { if?: Record<string, string[]> }): boolean => !!s.if && Object.entries(s.if).some(([k, cs]) => p.zhu?.picks[k] !== undefined && !cs.includes(p.zhu.picks[k] as string));

function nextOf(p: Player): { id: string; name: string; todo: string; level: number | null } | null {
  const at = p.zhu?.at ?? 0;
  const seq = zhuSeq(p);
  for (let i = at + 1; i < seq.length; i++) {
    const s = seq[i] as (typeof seq)[number];
    if (s.have?.(p) || skippedFor(p, s)) continue;

    if (s.if && Object.keys(s.if).some((k) => p.zhu?.picks[k] === undefined)) continue;
    const t = textOf(p, s.id);
    if (!t || !t.name) continue;
    return { id: s.id, ...fill(p, { name: t.name, todo: todoOf(p, s.id, t) }), level: s.level ?? null };
  }
  return null;
}

const AHEAD_FEATURE: Record<string, string> = { rike: '差事', mijing: '秘境', daoyou: '道友', dongfu: '洞府', boards: '榜单', npcs: '山中人物', benming: '本命法宝', yuan: '恩怨' };

function aheadOf(p: Player): string | null {
  const a = aheadRaw(p);
  if (!a) return a;
  const m = /^练到([一二三四])层/.exec(a);
  if (m && p.level >= '一二三四'.indexOf(m[1] as string)) return null;
  return a.replace(/^往后[，、]?/, '');
}

const AHEAD_SELF = new Set(['c1_koujue', 'c1_yelang']);
function aheadRaw(p: Player): string | null {
  const s = zhuSeq(p)[Math.min(p.zhu?.at ?? 0, zhuSeq(p).length - 1)];
  if (!s) return null;
  if (s.sect) {

    const seq0 = zhuSeq(p);
    for (let i = Math.min(p.zhu?.at ?? 0, seq0.length - 1) + 1; i < seq0.length; i++) {
      const x = seq0[i] as (typeof seq0)[number];
      if (skippedFor(p, x)) continue;
      const fs = (x.open ?? []).filter((f) => AHEAD_FEATURE[f]);
      const nm = textOf(p, x.id)?.name;
      if (fs.length && nm) return `「${nm}」之后，开${fs.map((f) => AHEAD_FEATURE[f]).join('、')}`;
    }
    return ZHU_AHEAD[s.level !== undefined && s.level >= 4 ? 'c2_xiaobi' : 'c2_xuanzong'] ?? null;
  }

  const seq = zhuSeq(p);
  const at = Math.min(p.zhu?.at ?? 0, seq.length - 1);
  for (let i = at; i >= 0; i--) {
    const k = seq[i]?.id ?? '';
    if (!Object.hasOwn(ZHU_AHEAD, k)) continue;

    if (AHEAD_SELF.has(k) && i < at) {
      for (let j = at; j < seq.length; j++) {
        const k2 = seq[j]?.id ?? '';
        if (j > i && Object.hasOwn(ZHU_AHEAD, k2)) return ZHU_AHEAD[k2] as string;
      }
      return null;
    }
    return ZHU_AHEAD[k] as string;
  }
  return null;
}

export function zhuOut(p: Player) {
  const z = zhuView(p);
  if (!z || 'done' in z) return z;

  if (z.needSect) return { ...z, tail: tailOf(p), next: null, ahead: aheadOf(p), name: '师门', todo: '先另投一家宗门', tip: '被逐出师门了：到宗门页另投一家。', chapterName: CHAPTER[z.chapter] ?? '', chapterSub: CHAPTER_SUB_DEFAULT, storyTitle: { title: '师门', sub: '' }, intro: null, options: null, paths: null, side: sideOf(p) };
  const t = textOf(p, z.id);
  if (!t) return z;
  const side = sideOf(p);
  return fill(p, {
    ...z,
    name: t.name,
    todo: todoOf(p, z.id, t),

    next: nextOf(p),
    ahead: aheadOf(p),
    tip: tipOf(p, z.id, textKey(p, z.id, t, 'tip') as string),
    chapterName: CHAPTER[z.chapter] ?? '',
    chapterSub: chapterSub(p, z.chapter, z.id),

    chapterGoal: chapterGoalOf(p, z.chapter, z.id),
    storyTitle:
      z.chapterFirst && cardOf(p, z.chapter)
        ? { title: CHAPTER[z.chapter], sub: (cardOf(p, z.chapter) as ChapterCard).name, goal: chapterGoalOf(p, z.chapter, z.id) ?? '', tap: true }
        : cardOf(p, z.chapter)?.goals && Object.hasOwn(cardOf(p, z.chapter)?.goals ?? {}, z.id)
          ? { title: '眼下的事变了', sub: '', goal: (cardOf(p, z.chapter)?.goals as Record<string, string>)[z.id], tap: true, small: true }
          : { title: t.name, sub: '' },

    intro: z.seen || z.wait != null ? null : introOf(p, z.id, t),

    options: picksOfText(p, z.id, t) ? Object.entries(picksOfText(p, z.id, t) as Record<string, PickDef>).filter(([id]) => !z.opts.length || z.opts.includes(id)).map(([id, v]) => ({ id, label: v.label })) : null,

    tail: tailOf(p),
    paths: t.paths ? Object.entries(t.paths).map(([id, v]) => ({ id, label: v.label, intro: v.intro })) : null,
    side,
    placeholder: t.placeholder === true,
  });
}

export function tipOf(p: Player, id: string, written: string): string {
  return noEntryWords(tipRaw(p, id, written));
}

export function noEntryWords(s: string): string {
  return s.replace(/点[「『]?(丹房|任务堂|差事)[」』]?/g, '点上头这一条').replace(/点左边[「『]?差事[」』]?/g, '点上头这一条');
}
function tipRaw(p: Player, id: string, written: string): string {
  const st = zhuSeq(p).find((x) => x.id === id);
  const g = st ? goalOf(p, st) : null;
  if (!g) return written;
  if (g.kind === 'event') {

    if (g.event === 'youli_back') return hasFeature(p, 'mijing') ? '点底下「历练」，进「游历」，挑最短的一趟，回来就算。' : '点底下「游历」，挑最短的一趟，回来就算。';
    if (g.event === 'mijing_result') return '点底下「历练」，进「秘境」那一张，进去走一趟，到点出来。';
    if (g.event === 'danfang') return '点上头这一条，进丹房开炉，炼戏里说的那一样。';
    if (g.event === 'gongfa_equip') return '点底下「功法」，换上新得的那一本。';
    if (g.event === 'loadout') return '点底下「行囊」，把东西放进储物袋。';
  }
  if (g.kind === 'all') return '点底下「坊市」，卖一样、买一样。';
  if (id === 'c2_xuanzong') return '点上头这一行，挑一家宗门拜入。';
  if (g.kind === 'fight' || g.kind === 'manual') return '点上头这一行，去打这一场。';
  if (g.kind === 'task') return '点上头这一条，进任务堂，做满三件。';
  if (g.kind === 'gate') return '修为圆满、丹备齐了，点上头这一行去冲关。';
  if (g.kind === 'ying') return '修为圆满、三样东西备齐了，点上头这一行去冲关。';
  if (g.kind === 'give') return `点上头这一行，把行囊里的东西送给${g.to}。`;
  if (g.kind === 'wait') return '时辰没到，先去做别的：差事、秘境、支线、丹房都行。';
  if (g.kind === 'event' && g.event === 'tongmen_any') return '点底下「同门」，同一位同门切磋、指点或送件东西。';
  if (g.kind === 'event' && g.event === 'quanfu_any') return '点底下「历练」，进每天午时、戌时开的全服秘境，出一回手。';
  return written;
}

function doneOf(p: Player, id: string, npc = false): { name: string; lines?: string[]; img: string } | null {
  const t = textOf(p, id);
  if (!t) return null;

  const done = ((npc ? ((textKey(p, id, t, 'done_npc') ?? textKey(p, id, t, 'done_shan')) as string[] | undefined) : (textKey(p, id, t, 'done_real') as string[] | undefined)) ?? textKey(p, id, t, 'done')) as string[] | undefined;
  const pages = introOf(p, id, t);
  const img = fill(p, pages)[pages.length - 1]?.img ?? 'st_yard';
  return { name: t.name, ...(done ? { lines: fill(p, done) } : {}), img };
}

function tailOf(p: Player) {
  return (p.zhu?.tail ?? []).flatMap((id) => {
    const d = doneOf(p, id);
    return d?.lines?.length ? [{ id, img: d.img, lines: d.lines }] : [];
  });
}

function jiLines(p: Player, id: string, key: 'win' | 'yzt_win' | 'yzt_retry'): string[] {
  const mine = zhuLines(p, id, key);
  return mine.length ? mine : fill(p, (ZHUJI_COMMON[key] as string[] | undefined) ?? []);
}

export function zhuEventText(e: GameEvent, p: Player): GameEvent {
  const id = e.id as string;
  if (e.kind === 'zhu_pick') {
    const t = textOf(p, id);
    const pk = t ? picksOfText(p, id, t) : undefined;
    const c = pk && Object.hasOwn(pk, e.choice as string) ? pk[e.choice as string] : undefined;

    const af = e.loseNone && c?.after_none ? c.after_none : c?.after;
    return c && af ? { ...e, lines: fill(p, af), ...(c.mark ? { mark: fill(p, c.mark) } : {}) } : e;
  }
  if (e.kind === 'zhu_done') {
    const d = doneOf(p, id, e.npc === true);

    const st = zhuSeq(p).find((x) => x.id === id);
    const led = st && goalOf(p, st)?.kind !== 'fight' && st.goal.kind !== 'gate' && st.goal.kind !== 'ying' && chapterLast(p, st) ? ledgerEv(p, st.chapter) : undefined;
    return d ? { ...e, name: d.name, ...(d.lines ? { lines: d.lines, img: d.img } : {}), ...(led ? { ledger: led } : {}) } : led ? { ...e, ledger: led } : e;
  }

  if (e.kind === 'zhu_duel') {
    const what = e.what as string;
    const won = !!e.won;
    const step = e.step as string;

    const partial = what === 'story' && won && e.done === false;
    const lines =
      what === 'yzt'
        ? jiLines(p, step, won ? 'yzt_win' : 'yzt_retry')
        : partial
          ? [`赢了一场，还差 ${(e.n as number) - (e.prog as number)} 场。`]
          : zhuLines(p, step, won ? 'win' : 'lose');
    const g = activeGongfa(p);
    const gear = [...new Set([...effectiveLoadout(p).slice(0, 3), g.id])].map((x) => ITEMS.get(x)?.icon).filter((x): x is string => !!x);

    const mt = what === 'story' ? textOf(p, step) : undefined;
    const img = mt ? fill(p, introOf(p, step, mt)).at(-1)?.img : undefined;

    const full = won && what === 'story' && !partial;
    const win = full ? { winMark: zhuStr(p, step, 'mark_win'), winGot: zhuStr(p, step, 'got_win') } : {};
    const coda = full && mt ? fill(p, codaOf(p, step, mt)) : [];
    const st = zhuSeq(p).find((x) => x.id === step);
    const led = full && st && chapterLast(p, st) ? ledgerEv(p, st.chapter) : undefined;
    return { ...e, ...(led ? { ledger: led } : {}), lines, ...(img ? { img } : {}), ...(win.winMark ? { winMark: win.winMark } : {}), ...(win.winGot ? { winGot: win.winGot } : {}), ...(coda.length ? { coda } : {}), me: { name: p.daohao, sub: levelName(e.what === 'yzt' && won ? p.level - 1 : p.level), head: `por_${p.xingxiang}`, qi: g.qi ?? 'qing', gear } };
  }

  if (e.kind === 'zhu_ji') {
    const step = e.step as string;
    const t = textOf(p, step);
    const pages = t ? fill(p, introOf(p, step, t)) : [];
    const coda = t ? fill(p, codaOf(p, step, t)) : [];
    const st = zhuSeq(p).find((x) => x.id === step);
    const led = st && chapterLast(p, st) ? ledgerEv(p, st.chapter) : undefined;
    return { ...e, ...(led ? { ledger: led } : {}), lines: jiLines(p, step, 'win'), img: pages.at(-1)?.img ?? 'st_scroll', ...(coda.length ? { coda } : {}) };
  }

  if (e.kind === 'zhu_ying') {
    const step = e.step as string;
    const t = textOf(p, step);
    const pages = t ? fill(p, introOf(p, step, t)) : [];
    const coda = t ? fill(p, codaOf(p, step, t)) : [];
    const st = zhuSeq(p).find((x) => x.id === step);
    const led = st && chapterLast(p, st) ? ledgerEv(p, st.chapter) : undefined;
    return { ...e, ...(led ? { ledger: led } : {}), lines: zhuLines(p, step, 'win'), img: pages.at(-1)?.img ?? 'st_scroll', ...(coda.length ? { coda } : {}), end: '元婴之后，下一卷未开' };
  }

  if (e.kind === 'zhu_got') return { ...e, name: ITEMS.get(e.id as string)?.name ?? '', icon: ITEMS.get(e.id as string)?.icon ?? '', tier: ITEMS.get(e.id as string)?.tier ?? 0 };
  if (e.kind === 'danfang') {
    if (!e.got) return e;
    const it = ITEMS.get(e.got as string);

    return { ...e, name: it?.name ?? '', icon: it?.icon ?? '', cat: it?.cat ?? '' };
  }

  if (e.kind === 'zhu_bank_pay') {
    const ls = (e.lingshi as number) || 0;
    return { ...e, lead: BANK_PAY_LEAD, rows: [...((e.xiuwei as number) > 0 || !((e.rike as number) > 0) ? [`师门替你记着的修为，补还 +${e.xiuwei as number}`] : []), ...(ls > 0 ? [`补不下的一份，折成灵石 +${ls}`] : []), ...((e.rike as number) > 0 ? [`先前记着的差事修为 ${e.rike as number}，一并补上`] : [])] };
  }

  if (e.kind === 'sect_join') {
    const c = XUAN_CARDS[e.id as string];
    return c ? { ...e, card: { title: `你入了${e.name as string}`, de: c.de.split('；'), wang: c.wang } } : e;
  }
  if (e.kind === 'sect_expel') return { ...e, lines: fill(p, SECT_TEXT[e.id as string]?.expel ?? []) };
  if (e.kind === 'zhu_kanxiang') return { ...e, say: fill(p, SECT_TEXT[p.sect ?? '']?.kanxiang ?? '') };
  if (e.kind === 'zhu_next') {
    const t = textOf(p, id);

    const gotNames = ((e.got as string[] | undefined) ?? []).map((x) => ITEMS.get(x)?.name).filter(Boolean);
    return t ? { ...e, name: t.name, todo: fill(p, todoOf(p, id, t)), ...(gotNames.length ? { gotNames } : {}) } : e;
  }
  return e;
}

function zhuStr(p: Player, id: string, key: string): string | undefined {
  const t = textOf(p, id);
  const v = t ? (textKey(p, id, t, key) as string | undefined) : undefined;
  return typeof v === 'string' && v ? fill(p, v) : undefined;
}

export function zhuLines(p: Player, id: string, key: string): string[] {
  const t = textOf(p, id);
  const v = t ? (textKey(p, id, t, key) as string[] | undefined) : undefined;
  return v ? fill(p, v) : [];
}

export function ledgerOf(p: Player, chapter: number): string[] {
  const z = p.zhu;
  if (!z) return [];

  const joined = chapter === 2 && typeof z.joined === 'string' ? XUAN_CARDS[z.joined]?.ledger : undefined;
  const won = new Set((z.won as string[] | undefined) ?? []);
  const rows: { pick: boolean; text: string }[] = [];
  zhuSeq(p).forEach((s, i) => {
    if (s.chapter !== chapter || i >= z.at) return;
    const t = textOf(p, s.id);
    if (!t) return;
    const c = z.picks[s.id];
    if (c !== undefined) {
      const pk = picksOfText(p, s.id, t);
      const m = pk && Object.hasOwn(pk, c) ? pk[c]?.mark : undefined;
      if (m) rows.push({ pick: true, text: fill(p, m) });
    } else if (won.has(s.id)) {
      const m = zhuStr(p, s.id, 'mark_win');
      if (m) rows.push({ pick: false, text: m });
    }
  });

  const uniq = rows.filter((r, i) => rows.findIndex((x) => x.text === r.text) === i);
  const all = uniq.length > 10 ? uniq.filter((r) => r.pick) : uniq;
  const lines = all.slice(0, joined ? 9 : 10).map((r) => r.text);
  return joined ? [joined, ...lines] : lines;
}

function ledgerEv(p: Player, chapter: number): { chapter: number; title: string; lines: string[] } | undefined {
  const lines = ledgerOf(p, chapter);
  return lines.length ? { chapter, title: `${CHAPTER[chapter] ?? ''}留下的账`, lines } : undefined;
}

export function stepName(p: Player, id: string): string {
  return textOf(p, id)?.name ?? id;
}

export function stepTodo(p: Player, id: string): string {
  const t = textOf(p, id);
  return t ? (fill(p, todoOf(p, id, t)) as string) : '';
}

export function zhuStories(p: Player) {
  if (!p.zhu) return [];
  const seq = zhuSeq(p);
  const upto = Math.min(p.zhu.at, seq.length - 1);
  const out: { id: string; chapter: string; name: string; pages: Pages }[] = [];
  for (let i = 0; i <= upto; i++) {
    const s = seq[i];
    if (!s) break;
    if (i === p.zhu.at && !p.zhu.seen) break;
    if (skippedFor(p, s)) continue;
    const t = textOf(p, s.id);
    if (!t) continue;
    const pages = introOf(p, s.id, t);
    if (pages.length) out.push({ id: s.id, chapter: CHAPTER[s.chapter] ?? '', name: t.name, pages: fill(p, pages) });

    if (i < p.zhu.at && chapterLast(p, s)) {
      const lines = ledgerOf(p, s.chapter);
      if (lines.length) out.push({ id: `ledger_${s.chapter}`, chapter: CHAPTER[s.chapter] ?? '', name: '留下的账', pages: [{ img: fill(p, pages).at(-1)?.img ?? 'st_scroll', lines }] });
    }
  }
  return out;
}

export const BANK_PAY_LEAD = '闭关之前修为早已圆满，多修的没处放，师门替你记着；破关之后补还给你，补不下的折成灵石。';

export function boonDetail(sectId: string): string {
  const b = sectById(sectId)?.boon;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const B = SECT_BOON;
  switch (b) {
    case 'dou':
      return `战力多 ${pct(B.dou)}`;
    case 'hu':
      return `养伤的时间只要 ${pct(B.huHeal)}；渡劫多 ${Math.round(B.huJie * 100)} 个点`;
    case 'yao':
      return `冲关丹药的效力多 ${pct(B.yaoPill - 1)}；丹房成丹多 ${Math.round(B.yaoLian * 100)} 个点`;
    case 'yuan':
      return `论道所得多 ${pct(B.yuanLundao - 1)}；结伴时战力再多 ${pct(B.yuanMate)}`;
    case 'zhen':
      return `守府时战力多 ${pct(B.zhenHome)}；被闯后护府的时间多 ${pct(B.zhenShield - 1)}`;
    case 'ming':
      return `濒死的时间只要 ${pct(B.mingDying)}；转世后护体的时间加倍`;
    case 'sha':
      return `秘境带回的灵石多 ${pct(B.sha - 1)}，历练修为多 ${pct(B.shaLilian - 1)}`;
    case 'du':
      return `败在你手下的人，伤的时间多 ${pct(B.du - 1)}；战力多 ${pct(B.duPower)}`;
    case 'huo':
      return `与人斗法多 ${Math.round(B.huo * 100)} 个点的把握`;
    case 'hun':
      return `斩一个人，得 ${B.hunHours / 2} 个时辰的修为`;
    case 'su':
      return `打坐快 ${pct(B.su - 1)}；代价：渡劫把握少 ${Math.round(MO_JIE_PENALTY * 100)} 个点`;
    case 'duo':
      return `闯府抢到的灵石多 ${pct(B.duo - 1)}`;
    default:
      return '';
  }
}
