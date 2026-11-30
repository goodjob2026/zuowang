import { type Player, FIX6A_TUNE, SUCCESS_CAP, autoPills, gateOf, preview, healHerbOf, item, nextSlot, qfEligible, shopLeft, sideStatus, slotName, statusAt, PILL_BONUS, SECT_BOON, hasBoon } from '@zuowang/rules';

export interface GateAfterLine {
  text: string;

  go?: 'bag' | 'shop' | 'rike' | 'side' | 'quanfu';

  sub?: string[];

  at?: number;
}
export interface GateAfter {

  hurt: { kind: 'hurt' | 'dying'; until: number } | null;

  fails: number;

  nextGain: number;
  lines: GateAfterLine[];
}
const CN = ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'];
const cnN = (n: number): string => (n <= 10 ? (CN[n] as string) : String(n));
const DAN_SHOW = ['dan_chongguandan', 'dan_xisuidan'] as const;

export function gateAfter(p: Player, now: number): GateAfter | null {
  if (FIX6A_TUNE.off) return null;
  const st = statusAt(p, now);
  const fails = p.gateFails ?? 0;
  if (!fails && st === 'ok') return null;
  const lines: GateAfterLine[] = [];
  const herb = healHerbOf(p);
  if (st !== 'ok' && herb) lines.push({ text: `行囊里有「${herb.name}」${herb.n} 株：吃了，伤当场就好`, go: 'bag' });

  const rk = (p.rike?.tasks ?? []).filter((t) => !t.done).length;
  if (p.zhu && p.sect && rk > 0) lines.push({ text: `任务堂还有 ${rk} 件差事可做，带着伤也做得了`, go: 'rike' });

  const capped = preview(p, autoPills(p), now).capped;
  const mult = hasBoon(p, 'yao') ? SECT_BOON.yaoPill : 1;
  const bits = DAN_SHOW.map((id) => {
    const left = shopLeft(p, id, now);
    return left === null ? null : { left, text: `${item(id).name} ${left > 0 ? `${cnN(left)}粒` : '今日买完了'}（一粒添 ${Number((((PILL_BONUS[item(id).tier] as number) * mult) * 100).toFixed(1))}%）` };
  }).filter((x): x is { left: number; text: string } => !!x);
  if (fails && bits.length && !capped) lines.push({ text: `坊市今日还可买${bits.every((b) => b.left === 0) ? '（明日卯时再换新）' : ''}`, sub: bits.map((b) => b.text), go: 'shop' });
  else if (fails && bits.length && capped) lines.push({ text: '把握已到天道所限，丹药添不上了' });

  const sd = sideStatus(p, now);
  if (sd.state === 'ready') lines.push({ text: '支线这一步今日就能做', go: 'side' });

  if (qfEligible(p)) {
    const ns = nextSlot(now);
    lines.push({ text: `全服秘境${slotName(ns)}开，去与同门打一回大妖`, go: 'quanfu', at: ns });
  }
  let nextGain = 0;
  if (gateOf(p.level) >= 0 && gateOf(p.level) < 3) {
    const c = structuredClone(p);
    c.gateFails = fails + 1;

    nextGain = Math.max(0, Math.round((Math.min(SUCCESS_CAP, preview(c, autoPills(c), now).raw) - Math.min(SUCCESS_CAP, preview(p, autoPills(p), now).raw)) * 1000) / 1000);
  }
  return { hurt: st === 'ok' ? null : { kind: st, until: p.statusUntil }, fails, nextGain, lines };
}
