import {
  type Player,
  type QfEvent,
  type QfStance,
  QF_STANCES,
  QUANFU,
  caiHave,
  caiOn,
  caiSwapBlock,
  QUANFU_TEXT,
  type World,
  HOUR,
  item,
  nextSlot,
  placeAt,
  placeOf,
  qfActBlock,
  qfCard,
  qfClaimable,
  qfCurrent,
  qfDuoTargets,
  qfEligible,
  isBotId,
  qfFighters,
  qfHp,
  qfLastDone,
  qfMates,
  qfMove,
  qfMult,
  qfPreview,
  qfSectScores,
  resetDay,
  sectById,
  slotName,
} from '@zuowang/rules';
import { pubId } from './views.ts';

const sectName = (id?: string) => (id ? (sectById(id)?.name ?? '') : '');

function cardOf(w: World, ev: QfEvent, p: Player) {
  const r = ev.results[p.id];
  if (!r) return null;
  const pl = placeOf(ev.place);
  const ending = ev.by === 'players' ? (ev.killerName && ev.killer !== p.id ? QUANFU_TEXT.ending.last.replace('{who}', ev.killerName) : QUANFU_TEXT.ending.players) : QUANFU_TEXT.ending.helpers;

  const topName = ev.top3?.[0]?.name ?? ev.killerName ?? '';
  const topIsMe = !!ev.top3?.[0] && ev.fighters[p.id]?.name === ev.top3[0].name;
  const killLines = (pl.kill?.length ? pl.kill : pl.win).map((t) => t.replace('{top}', topIsMe ? '你' : topName));
  const story = [...(ev.by === 'players' ? killLines : pl.helper), ...(ev.by === 'players' && ev.killerName ? [pl.last.replace('{who}', ev.killer === p.id ? '你' : ev.killerName)] : [])];
  const cai = caiHave(p);
  return {
    id: ev.id,
    kind: r.kind,
    place: pl.name,
    boss: pl.boss,
    ending,
    story,
    acts: r.acts,
    credit: r.credit,
    rank: r.rank,
    of: r.of,
    items: r.items.map((id) => {
      const it = item(id);
      return { id, name: it.name, tier: it.tier, icon: it.icon };
    }),
    gong: r.gong,
    cai: r.cai ?? 0,
    caiName: pl.cai.name,

    caiTotal: cai.total,
    caiNeed: QUANFU.caiNeed,

    top3: (ev.top3 ?? []).map((x) => ({ name: x.name, dmg: x.dmg, bot: !!x.bot, me: ev.fighters[p.id]?.name === x.name })),
    by: ev.by ?? 'helpers',
    attend: QUANFU.attendActs,
    lingshi: r.lingshi ?? 0,
    sectTop: r.sectTop,
    stole: r.stole,
    lost: r.lost,
    paid: r.paid,
    sects: ev.sects.slice(0, 3).map((s) => ({ name: s.name, score: s.score, in: s.in, of: s.of, mine: s.sect === p.sect })),
    at: r.at,
    endedAt: ev.endedAt ?? ev.end,
  };
}

export function quanfuView(p: Player, w: World, now: number) {
  if (!qfEligible(p)) return null;
  const ev = qfCurrent(w, now);
  const ns = nextSlot(now);
  const nextPl = placeAt(w, ns);
  const claimEv = qfClaimable(w, p, now);
  const cardRaw = qfCard(w, p);
  const out: Record<string, unknown> = {
    now,
    next: { start: ns, end: ns + QUANFU.openHours * HOUR, name: slotName(ns), place: nextPl.name, boss: nextPl.boss },
    cur: null,
    claim: claimEv
      ? { id: claimEv.id, place: placeOf(claimEv.place).name, boss: placeOf(claimEv.place).boss, until: (claimEv.endedAt ?? claimEv.end) + QUANFU.claimHours * HOUR, left: QUANFU.claimDay - (p.qf && p.qf.day === resetDay(now) ? p.qf.claimed : 0) }
      : null,
    card: cardRaw ? cardOf(w, cardRaw.ev, p) : null,

    cai: caiOn() ? { total: caiHave(p).total, need: QUANFU.caiNeed, by: caiHave(p).by, no: caiSwapBlock(p, now) } : null,
    last: null,
  };
  const last = qfLastDone(w);
  if (last) out.last = { id: last.id, place: placeOf(last.place).name, boss: placeOf(last.place).boss, endedAt: last.endedAt ?? last.end, slot: slotName(last.start), mine: !!last.results[p.id] };
  if (ev) {
    const pl = placeOf(ev.place);
    const hp = qfHp(ev, now);
    const mv = qfMove(ev, now);
    const f = ev.fighters[p.id];
    const rows = qfFighters(ev).sort((a, b) => b.dmg - a.dmg || a.name.localeCompare(b.name, 'zh'));
    const myRank = rows.findIndex((x) => x.pid === p.id) + 1;
    const block = qfActBlock(w, p, ev, now);
    const pv = qfPreview(w, p, ev, now);
    const mates = qfMates(w, ev, p);
    const targets = qfDuoTargets(w, ev, p, now);
    const duoLeft = QUANFU.duoMax - (f?.duo ?? 0);
    const sects = qfSectScores(w, ev);
    out.cur = {
      id: ev.id,
      place: { id: pl.id, name: pl.name, boss: pl.boss, kind: pl.kind },
      open: pl.open,
      start: ev.start,
      end: ev.end,
      hp: { pct: hp.pct, left: hp.left, max: hp.max },
      n: hp.n,
      helpers: QUANFU_TEXT.helpers,
      move: { id: mv.move, name: mv.name, hint: mv.hint, until: mv.until },
      me: {
        acts: f?.acts ?? 0,
        max: QUANFU.acts,
        left: QUANFU.acts - (f?.acts ?? 0),
        dmg: f?.dmg ?? 0,
        rank: myRank,
        nextAt: f && f.lastAt ? f.lastAt + QUANFU.gapMin * 60_000 : 0,
        block,
        mates,
        mateBonus: Math.round(QUANFU.mateStep * mates * 100),
        sect: sectName(p.sect),

        sectOthers: p.sect ? [...w.players.values()].filter((o) => o.id !== p.id && !o.npc && !isBotId(o.id) && o.sect === p.sect && !o.needRebirth && qfEligible(o)).length : 0,
      },
      stances: QF_STANCES.map((s: QfStance) => ({ id: s, name: QUANFU_TEXT.stances[s].name, hint: QUANFU_TEXT.stances[s].hint, val: pv[s], good: (QUANFU.counter[s]?.[mv.move] ?? 1) > 1, bad: (QUANFU.counter[s]?.[mv.move] ?? 1) < 1, mult: qfMult(s, mv.move) })),
      rows: rows.slice(0, 6).map((x) => ({ name: x.name, sect: sectName(x.sect), dmg: x.dmg, me: x.pid === p.id, mate: !!p.sect && x.sect === p.sect && x.pid !== p.id, bot: !!x.bot })),
      lead: sects[0] ? { name: sects[0].name, score: sects[0].score, in: sects[0].in, of: sects[0].of, mine: sects[0].sect === p.sect } : null,
      duo: {
        can: !block && targets.length > 0 && duoLeft > 0,
        why: block ?? (!p.sect ? '没有师门，无从相夺' : duoLeft <= 0 ? `这一回已夺过 ${QUANFU.duoMax} 次` : targets.length === 0 ? '场上没有可夺的人（要是对头宗门，或记着账的异门）' : null),
        targets: targets.map((x) => ({ id: pubId(w.seed, x.f.pid), name: x.f.name, sect: sectName(x.f.sect), dmg: x.f.dmg, why: x.why, take: Math.min(QUANFU.duoCap, Math.max(1, Math.round(x.f.dmg * QUANFU.duoShare))) })),
      },
    };
  }
  return out;
}
