import { DAY, FIX6B_TUNE, SECT_EXPEL, SECT_EXPEL_GRACE_MS } from './config.ts';
import { type Player, addItem } from './player.ts';
import { type Boon, hasBoon } from './sectside.ts';
import { ZHU_SKEL } from './content.ts';
import { shimenReset } from './shimen.ts';
export { type Boon, hasBoon } from './sectside.ts';
import type { GameEvent } from './events.ts';

export type Side = 'zheng' | 'mo';
export interface Sect {
  id: string;
  name: string;
  side: Side;

  master: string;
  npc: string;

  guide?: boolean;

  envoy?: { name: string; npc: string };

  qi: string;
  boon: Boon;

  rival: string;

  gongfa: string[];
}

export const SECTS: readonly Sect[] = [
  { id: 'qingyun', name: '青云门', side: 'zheng', master: '田不易', npc: 'npc_tian_buyi', qi: 'lei', boon: 'dou', rival: 'guiwang', gongfa: ['gf_zi_dian_jian_jue', 'gf_jiu_xiao_lei_yin_jian', 'gf_shen_jian_yu_lei_zhen_jue'] },
  { id: 'tianyin', name: '天音寺', side: 'zheng', master: '普泓上人', npc: 'npc_pu_hong', qi: 'fo', boon: 'hu', rival: 'wandu', gongfa: ['gf_qing_lian_yang_hun_jue', 'gf_wu_xiang_jie_zhi', 'gf_da_fan_bo_re'] },
  { id: 'huangfeng', name: '黄枫谷', side: 'zheng', master: '李化元', npc: 'npc_li_huayuan', qi: 'mu', boon: 'yao', rival: 'guiling', gongfa: ['gf_hui_chun_jue', 'gf_yi_mu_chang_sheng_jue', 'gf_qing_yuan_jian_jue'] },
  { id: 'yanyue', name: '掩月宗', side: 'zheng', master: '南宫婉', npc: 'npc_nangong_wan', qi: 'bing', boon: 'yuan', rival: 'hehuan', gongfa: ['gf_yue_hua_tu_na_fa', 'gf_han_shuang_zhi'] },
  { id: 'xinggong', name: '星宫', side: 'zheng', master: '凌玉灵', npc: 'npc_ling_yuling', qi: 'qing', boon: 'zhen', rival: 'liudao', gongfa: ['gf_shou_xin_jue', 'gf_xuan_guan_shou_yi_fa'] },
  { id: 'lingxi', name: '灵溪宗', side: 'zheng', master: '张大胖', npc: 'npc_zhang_dapang', guide: true, qi: 'huo', boon: 'ming', rival: 'xuexi', gongfa: ['gf_jiu_yang_nuan_mai_gong', 'gf_lie_yang_zhang'] },
  { id: 'guiwang', name: '鬼王宗', side: 'mo', master: '鬼王', npc: 'npc_guiwang', envoy: { name: '碧瑶', npc: 'npc_bi_yao' }, qi: 'mo', boon: 'sha', rival: 'qingyun', gongfa: ['gf_bi_xue_mo_jian_jue', 'gf_xiu_luo_xue_dao', 'gf_si_ling_xue_zhen'] },
  { id: 'wandu', name: '万毒门', side: 'mo', master: '秦无炎', npc: 'npc_qin_wuyan', qi: 'mo', boon: 'du', rival: 'tianyin', gongfa: ['gf_yan_luo_cui_ming_zhang', 'gf_huang_quan_mo_yuan_gong'] },
  { id: 'hehuan', name: '合欢宗', side: 'mo', master: '董萱儿', npc: 'npc_dong_xuaner', guide: true, qi: 'mo', boon: 'huo', rival: 'yanyue', gongfa: ['gf_gou_hun_duo_po_shou', 'gf_she_hun_da_fa'] },
  { id: 'guiling', name: '鬼灵门', side: 'mo', master: '王蝉', npc: 'npc_wang_chan', qi: 'mo', boon: 'hun', rival: 'huangfeng', gongfa: ['gf_lian_hun_fan_jue', 'gf_shi_hun_gong'] },
  { id: 'liudao', name: '六道宗', side: 'mo', master: '六道极圣', npc: 'npc_liudao_jisheng', qi: 'mo', boon: 'su', rival: 'xinggong', gongfa: ['gf_shi_ling_da_fa', 'gf_liu_dao_mo_dao_jue'] },

  { id: 'xuexi', name: '血溪宗', side: 'mo', master: '宋君婉', npc: 'npc_song_junwan', qi: 'mo', boon: 'duo', rival: 'lingxi', gongfa: ['gf_xue_jian_jue', 'gf_xue_xi_lian_ti_jue'] },
  { id: 'kaoshan', name: '靠山宗', side: 'mo', master: '靠山老祖', npc: 'npc_kaoshan_laozu', qi: 'mo', boon: 'duo', rival: 'lingxi', gongfa: ['gf_xue_ying_dun_mo_jue', 'gf_xue_dao_jing'] },
];
const BY_ID = new Map(SECTS.map((s) => [s.id, s] as const));
export const sectOf = (p: Pick<Player, 'sect'>): Sect | null => (p.sect ? (BY_ID.get(p.sect) ?? null) : null);

export const zhuReady = (id: string): boolean => Object.hasOwn(ZHU_SKEL, id);
export const sectById = (id: string): Sect | null => BY_ID.get(id) ?? null;

export function sectChoices(p: Player): Sect[] {
  const side: Side = p.expel ? (p.expel.from === 'zheng' ? 'mo' : 'zheng') : p.shane >= 0 ? 'zheng' : 'mo';
  const ready = SECTS.filter((s) => s.id !== p.sect && zhuReady(s.id));

  if (p.expel) return ready.filter((s) => s.side === side);

  if (sectNeutral(p)) return ready;
  return [...ready.filter((s) => s.side === side), ...ready.filter((s) => s.side !== side)];
}

export const sectFit = (p: Pick<Player, 'shane'>, s: Sect): boolean => sectNeutral(p) || s.side === (p.shane >= 0 ? 'zheng' : 'mo');

export const sectNeutral = (p: Pick<Player, 'shane'>): boolean => Math.abs(p.shane) <= FIX6B_TUNE.sectNeutral;

export function sectJoin(p: Player, id: string, now: number): GameEvent[] {
  const s = BY_ID.get(id);
  if (!s) throw new Error('没有这一家');
  if (p.sect && !p.expel) throw new Error('你已有师门');
  if (!sectChoices(p).some((x) => x.id === id)) throw new Error(s.side === 'zheng' ? '这一家不收你这样的人' : '这一家瞧不上你这样的人');
  const was = p.expel?.sect ?? null;
  p.sect = s.id;
  delete p.expel;
  p.sectAt = now;
  shimenReset(p);

  const gf = s.gongfa[0] as string;
  return [{ kind: 'sect_join', id: s.id, name: s.name, side: s.side, master: s.master, gongfa: gf, ...(was ? { was } : {}) }];
}

export function sectExpelCheck(p: Player, now: number, out: GameEvent[]): void {
  const s = sectOf(p);
  if (!s || p.expel) return;
  if ((s.side === 'zheng' && p.shane <= -SECT_EXPEL) || (s.side === 'mo' && p.shane >= SECT_EXPEL)) {
    p.expel = { from: s.side, sect: s.id, at: now, until: now + SECT_EXPEL_GRACE_MS };
    delete p.sect;
    delete p.shimen;
    out.push({ kind: 'sect_expel', id: s.id, name: s.name, master: s.master, side: s.side, until: p.expel.until });
  }
}

export const expelLate = (p: Player, now: number): boolean => !!p.expel && now >= p.expel.until;
export const SECT_GRACE_DAYS = SECT_EXPEL_GRACE_MS / DAY;

export function sectSecond(p: Player): string | null {
  const gf = sectOf(p)?.gongfa[1];
  if (!gf || (p.inv[gf] ?? 0) > 0) return null;
  addItem(p, gf, 1);
  return gf;
}

const NPC_SECT: Record<string, string> = Object.fromEntries([...SECTS.map((s) => [s.npc, s.id] as const), ['npc_bi_yao', 'guiwang']]);
export function npcSect(p: Player): void {
  if (p.npc && !p.sect && NPC_SECT[p.npc]) p.sect = NPC_SECT[p.npc] as string;
}
