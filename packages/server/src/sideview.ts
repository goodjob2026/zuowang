import { type Player, type SideRaw, sideBrewInfo, sideFightOdds, sideGiveInfo, sideIntro, sideLine, sidePicksOf, sideStatus, sideTip, sideOf, sideWhen } from '@zuowang/rules';

const GO: Record<string, string> = { youli: '去游历', mijing: '进秘境', danfang: '去丹房', give: '去送', fight: '去斗法', pick: '去定夺', story: '去看' };
function row(t: ReturnType<typeof sideStatus>, now: number, step?: SideRaw, seen = false): { text: string; btn: string; grey: boolean } | null {
  const name = (t.line?.name as string) ?? '';
  switch (t.state) {
    case 'offer':
      return { text: `支线：${t.line?.hook as string}`, btn: '接', grey: false };
    case 'ready':
      return { text: `支线：${name}——${step?.todo as string}`, btn: seen ? (GO[(step?.goal as { kind: string }).kind] ?? '去') : '听他说完', grey: false };
    case 'rest':
      return { text: `支线：${name}——下一步：${sideWhen(t.readyAt as number, now)}可续`, btn: '', grey: true };
    case 'wait':
      return { text: `支线：${t.lastName ?? ''}已了，新的一桩${sideWhen(t.readyAt as number, now)}再来`, btn: '', grey: true };
    default:
      return null;
  }
}
export function sideView(p: Player, now: number) {
  const t = sideStatus(p, now);
  if (t.state === 'off') return null;
  const s = sideOf(p);

  if (t.state === 'none' && !s.tail.length) return null;
  const sts = (t.line?.steps ?? []) as SideRaw[];
  const cur = (t.state === 'ready' || t.state === 'rest') && t.idx !== undefined ? (sts[t.idx] as SideRaw) : undefined;
  const picks = s.picks;
  const g = (cur?.goal ?? {}) as Record<string, string>;
  const step = cur
    ? {
        id: cur.id as string,
        name: cur.name as string,
        todo: cur.todo as string,
        tip: sideTip(cur, p),
        kind: g.kind as string,

        seen: s.seen === cur.id || g.kind === 'give',
        goal: { to: g.to, item: g.item, what: g.what, stuff: g.stuff },

        ...(t.state === 'ready'
          ? {
              ...(g.kind === 'give' ? {} : { intro: sideIntro(cur, picks) }),
              ...(g.kind === 'pick' ? { picks: Object.entries(sidePicksOf(cur, picks) ?? {}).map(([id, v]) => ({ id, label: v.label })) } : {}),
              ...(g.kind === 'give' ? { give: sideGiveInfo(p, cur) } : {}),
              ...(g.kind === 'danfang' ? { brew: sideBrewInfo(p, now) } : {}),
              ...(g.kind === 'fight' ? { fight: sideFightOdds(p, now) } : {}),
            }
          : {}),
      }
    : null;
  return {
    state: t.state,
    row: row(t, now, cur, s.seen === cur?.id || g.kind === 'give'),

    readyAt: (t.state === 'rest' || t.state === 'wait') && t.readyAt ? t.readyAt : null,
    when: (t.state === 'rest' || t.state === 'wait') && t.readyAt ? sideWhen(t.readyAt, now) : null,
    line: t.line ? { id: t.line.id as string, name: t.line.name as string, hook: t.line.hook as string, n: t.state === 'offer' || t.state === 'wait' ? 0 : (t.idx ?? 0), of: sts.length } : null,
    step,
    tail: s.tail,
    hist: s.hist.map((h) => ({ line: h.line, lineName: (sideLine(h.line)?.name as string) ?? '', step: h.step, name: ((sideLine(h.line)?.steps as SideRaw[] | undefined)?.find((x) => x.id === h.step)?.name as string) ?? '' })),
    banlv: s.banlv.map((b) => b.name),
    titles: s.titles,
    jiu: s.jiu,
    accounts: s.accounts,
    block: p.stay ? '人在秘境里，出来再说' : p.youli ? '在外游历，回来再说' : null,
  };
}
