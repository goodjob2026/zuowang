import { DAN_TUNE, FIX6A_TUNE, GATES, GUAN_FROM_GATE, MAX_PILLS_PER_ATTEMPT, PILL_BONUS, REALMS, ZHU_CHONG_NEED, ZHU_DAN_ID, ZHU_YIN_ID, need } from './config.ts';
import { guanId, shopDailyLimit } from './dan.ts';
import { brewNeed } from './danfang.ts';
import { MI_REALMS, item } from './content.ts';
import { miLayerOf } from './calendar.ts';
import { pillFits, preview } from './breakthrough.ts';
import { zhuyaoGiftState } from './shimen.ts';
import { type Player, gateOf, realmOf } from './player.ts';
import { CATALOG, bandSkus, gateSkus, markedUp } from './shop.ts';
import { ZHU_COMMON_N, chongSources, danHave, danSources, gateDanNeed, hasFeature, yinSource, zhuSeq } from './zhuxian.ts';

export type HaichaGo = 'zhu' | 'shop' | 'mijing' | 'danfang' | 'home';
export interface HaichaWhere {
  text: string;
  go?: HaichaGo;

  done?: boolean;
}
export interface HaichaRow {
  id: 'xiuwei' | 'story' | 'dan' | 'chong' | 'yin' | 'guan' | 'pill' | 'body';
  name: string;
  have: string;
  need: string;

  lack: string | null;
  ok: boolean;

  optional?: boolean;

  note?: string;
  where: HaichaWhere[];
}
export interface Haicha {

  gate: number;

  toRealm: string;

  onGate: boolean;
  rows: HaichaRow[];

  allOk: boolean;

  line: string;
}
export interface HaichaNames {

  step: (id: string) => string;

  todo: (id: string) => string;
}

const ZHU_DAN_FALLBACK = 3;
const TIER_NAMES = ['凡品', '灵品', '玄品', '地品', '天品', '仙品'];
const CNUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

const LI = (n: number): string => (n === 2 ? '两' : (CNUM[n] ?? String(n)));

function stepWheres(srcs: { id: string; done: boolean }[], names: HaichaNames): HaichaWhere[] {
  let first = true;
  return srcs.map((x) => {
    const w: HaichaWhere = { text: `${names.step(x.id)}：${names.todo(x.id)}`, done: x.done };
    if (!x.done && first) {
      w.go = 'zhu';
      first = false;
    }
    return w;
  });
}

function brewWheres(p: Player, pillId: string, canGo: boolean, now?: number): HaichaWhere[] {
  const n = brewNeed(p, pillId);

  const gift = now !== undefined && n.zhuyao.have < 1 ? zhuyaoGiftState(p, now) : null;
  const zyText = gift?.stuck ? (gift.no === null ? `主药：缺「${n.zhuyao.name}」，门里肯赐一味，去任务堂领；或进秘境、游历去寻` : `主药：缺「${n.zhuyao.name}」，再候几日师门赐下，或进秘境、游历去寻`) : null;
  const herbOk = n.herb.have >= n.herb.need;
  return [
    { text: n.ok ? '丹房：料都齐了，开炉便是' : '丹房：自己开炉炼成', go: canGo ? 'danfang' : undefined },
    { text: n.fang.known ? '丹方' : `丹方：没有「${n.fang.name}」，过了上一关、师门升级、秘境里都得`, done: n.fang.known },
    { text: n.zhuyao.have >= 1 ? '主药' : zyText ?? `主药：缺「${n.zhuyao.name}」，品级更高的也行；秘境每趟走完可得，游历也带得回`, done: n.zhuyao.have >= 1 },
    { text: herbOk ? '草药' : `草药：${TIER_NAMES[n.herb.tier]}以上 ${n.herb.need} 株，还差 ${n.herb.need - n.herb.have} 株；秘境、游历带得回，坊市也有卖`, done: herbOk },
  ];
}

function shopSells(id: string): boolean {
  if (CATALOG.some((s) => s.id === id)) return true;
  for (let r = 0; r < REALMS.length; r++) if ([...bandSkus(r), ...gateSkus(r)].some((s) => s.id === id)) return true;
  return false;
}

function treasureRealms(layer: 0 | 1 | 2, id: string): string[] {
  return MI_REALMS.filter((r) => (r.layers[layer]?.treasures ?? []).includes(id)).map((r) => r.name);
}

export function gateHaicha(p: Player, now: number, names: HaichaNames, gate: number = realmOf(p.level)): Haicha | null {
  if (gate < 0 || gate >= GATES.length) return null;
  const gateLevel = gate * 4 + 3;
  const onGate = gateOf(p.level) === gate && p.level === gateLevel;
  if (p.level > gateLevel) return null;
  const rows: HaichaRow[] = [];

  {
    const n = need(p.level);
    const full = onGate && p.xiuwei >= n;
    const cheng = full ? 10 : Math.max(0, Math.min(9, Math.floor((p.xiuwei / n) * 10 + 1e-9)));
    const layersLeft = gateLevel - p.level;
    rows.push({
      id: 'xiuwei',
      name: '修为圆满',
      have: onGate ? (full ? '已圆满' : `${cheng} 成`) : `${REALMS[realmOf(p.level)]}${'一二三四'[p.level % 4]}层`,
      need: onGate ? '圆满' : `${REALMS[gate]}四层圆满`,
      lack: full ? null : onGate ? `还差 ${10 - cheng} 成` : `还差${CNUM[layersLeft]}层，再修满`,
      ok: full,
      where: full ? [] : [{ text: '打坐，点人采气，一口一口地修', go: 'home' }],
    });
  }

  const z = p.zhu;
  const mainline = !!z && !z.old && zhuSeq(p).length > 0;
  if (mainline && gate === 0) {

    const seq = zhuSeq(p);
    const gi = seq.findIndex((x) => x.goal.kind === 'gate');
    const needN = gateDanNeed(p) || ZHU_DAN_FALLBACK;
    const have = danHave(p);
    const byStory = onGate && (gi >= 0 ? (z?.at ?? 0) < gi : (z?.at ?? 0) < ZHU_COMMON_N);
    if (byStory) {
      rows.push({
        id: 'story',
        name: '主线',
        have: '前头的事没办完',
        need: '办到「筑基」那一步',
        lack: '筑基要照主线走，先把前头的事办完',
        ok: false,
        where: [{ text: '点主页上那一条主线，照着办', go: 'zhu' }],
      });
    }
    if (needN > 0) {
      const lack = Math.max(0, needN - have);
      rows.push({
        id: 'dan',
        name: '筑基丹',

        have: `${Math.min(have, needN)} 粒`,
        need: `${needN} 粒`,
        lack: lack > 0 ? `还差 ${lack} 粒` : null,
        ok: lack === 0,
        ...(have > needN ? { note: `${LI(needN)}粒已齐（另余${LI(have - needN)}粒）` } : {}),

        where: [
          ...stepWheres(danSources(p), names),
          { text: shopSells(ZHU_DAN_ID) ? '坊市：有卖' : '坊市：不卖', go: shopSells(ZHU_DAN_ID) ? 'shop' : undefined },
          ...treasureRealms(miLayerOf(realmOf(p.level)), ZHU_DAN_ID).map((nm): HaichaWhere => ({ text: `秘境：${nm}，守宝的手里有它`, go: 'mijing' })),
          ...(hasFeature(p, 'danfang') ? (DAN_TUNE.off ? [{ text: `丹房：三株${TIER_NAMES[item(ZHU_DAN_ID).tier]}草药一炉，有机会出`, go: 'danfang' } as HaichaWhere] : brewWheres(p, ZHU_DAN_ID, true)) : []),
        ],
      });
    }
  }
  if (mainline && gate === 1) {
    const chong = Number(z?.chong ?? 0);
    rows.push({
      id: 'chong',
      name: '本门心法',
      have: `${Math.min(chong, ZHU_CHONG_NEED)} 重`,
      need: `${ZHU_CHONG_NEED} 重`,
      lack: chong < ZHU_CHONG_NEED ? `还差 ${ZHU_CHONG_NEED - chong} 重` : null,
      ok: chong >= ZHU_CHONG_NEED,

      ...(FIX6A_TUNE.off ? {} : { note: '心法：主线里师门传的，不是行囊里的功法' }),
      where: stepWheres(chongSources(p), names),
    });
    const yin = yinSource(p);
    rows.push({
      id: 'yin',
      name: '金丹引',
      have: z?.yin ? '1 样' : '没有',
      need: '1 样',
      lack: z?.yin ? null : '还差 1 样',
      ok: !!z?.yin,
      where: yin ? [...stepWheres([yin], names), { text: shopSells(ZHU_YIN_ID) ? '坊市：有卖' : '坊市：不卖' }] : [{ text: '主线里的一桩事所得' }],
    });
  }

  const gid = guanId(gate);
  if (!DAN_TUNE.off && gate >= GUAN_FROM_GATE && gid) {
    const have = p.inv[gid] ?? 0;
    const n = brewNeed(p, gid);
    rows.push({
      id: 'guan',
      name: item(gid).name,
      have: `${have} 粒`,
      need: '1 粒',
      lack: have >= 1 ? null : '还差 1 粒',
      ok: have >= 1,
      where: have >= 1
        ? []
        : [
            ...brewWheres(p, gid, hasFeature(p, 'danfang'), now),
            { text: `秘境：守宝的手里最常见，先掉「${n.fang.name}」，有了丹方便掉丹本身`, go: 'mijing' },
            ...(gate === GUAN_FROM_GATE ? [{ text: `师门：升到最高一级，另赐「${n.fang.name}」` } as HaichaWhere] : []),
            { text: '夺取：斗法胜了，对方身上若带着，可以取来' },
          ],
    });
  }

  if (gate >= 1) {
    const owned = Object.entries(p.inv).filter(([id, n]) => n > 0 && (() => { try { return pillFits(id, gate); } catch { return false; } })());
    const have = owned.reduce((s, [, n]) => s + n, 0);
    const tupo = gate < 3;
    const where: HaichaWhere[] = [];

    const skus = [...CATALOG, ...gateSkus(gate)].filter((s) => {
      try {
        return pillFits(s.id, gate);
      } catch {
        return false;
      }
    });
    for (const s of skus) {
      const lim = shopDailyLimit(s.id);
      where.push({ text: `坊市：${item(s.id).name}，${markedUp(s.id, s.price)} 灵石${lim !== null ? `，每日限 ${lim} 粒` : ''}，添 ${Math.round((PILL_BONUS[item(s.id).tier] as number) * 100)}% 把握`, go: 'shop' });
    }
    where.push({ text: '秘境：夺宝时偶尔掉出，品级高的添得多', go: 'mijing' });
    if (hasFeature(p, 'danfang')) where.push({ text: DAN_TUNE.off ? '丹房：三株同品草药一炉，有机会出' : '丹房：有丹方、有主药，就能指定炼', go: 'danfang' });
    rows.push({
      id: 'pill',
      name: tupo ? '突破丹' : '渡劫丹',
      have: `${have} 粒`,
      need: `至多带 ${MAX_PILLS_PER_ATTEMPT} 粒`,
      lack: null,
      ok: true,
      optional: true,
      where,
    });
  }

  if (onGate) {
    const r = preview(p, [], now).reason;
    const why: Record<string, [string, string, string]> = {
      dyingCannot: ['重伤濒死', '养好了伤再冲', '养伤'],
      inMijing: ['在秘境里', '出了秘境再冲', '秘境'],
      away: ['在外游历', '游历回来再冲', '游历'],
    };
    if (r && why[r]) {
      const [have, lack] = why[r] as [string, string, string];
      rows.push({ id: 'body', name: '此刻', have, need: '身无大碍，人在山中', lack, ok: false, where: [] });
    }
  }

  const missing = rows.filter((r) => !r.optional && !r.ok);
  const allOk = missing.length === 0;
  return { gate, toRealm: REALMS[gate + 1] ?? '仙界', onGate, rows, allOk, line: allOk ? (onGate ? '都齐了，可以冲了' : '都齐了') : `还差 ${missing.length} 样` };
}
