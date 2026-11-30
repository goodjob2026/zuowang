import fabaoRaw from '../content/fabao.json' with { type: 'json' };
import gongfaRaw from '../content/gongfa.json' with { type: 'json' };
import mijingRaw from '../content/mijing.json' with { type: 'json' };
import npcStagesRaw from '../content/npcstages.json' with { type: 'json' };
import qiyuRaw from '../content/qiyu.json' with { type: 'json' };
import qiyuAfterRaw from '../content/qiyuafter.json' with { type: 'json' };
import textsRaw from '../content/texts.json' with { type: 'json' };
import wenxinRaw from '../content/wenxin.json' with { type: 'json' };
import yaoRaw from '../content/yao.json' with { type: 'json' };
import yaoMovedRaw from '../content/yao_moved.json' with { type: 'json' };
import youliRaw from '../content/youli.json' with { type: 'json' };
import inheritRaw from '../content/inherit.json' with { type: 'json' };
import mijing5Raw from '../content/mijing5.json' with { type: 'json' };
import stages5Raw from '../content/stages5.json' with { type: 'json' };
import rensheRaw from '../content/renshe.json' with { type: 'json' };
import zhuxianRaw from '../content/zhuxian.json' with { type: 'json' };
import shimenRaw from '../content/shimen.json' with { type: 'json' };
import quanfuRaw from '../content/quanfu.json' with { type: 'json' };
import sideRaw from '../content/side.json' with { type: 'json' };
import storyItemsRaw from '../content/story_items.json' with { type: 'json' };
import dan5Raw from '../content/dan5.json' with { type: 'json' };
import { BRACELET_SLOTS, FABAO_ROLE, type FabaoRole } from './config.ts';

export type Focus = 'zuo' | 'dou' | 'jie' | 'shang' | 'yun';
export type YaoType = 'dan' | 'cao' | 'fu';
export type YaoEffect = 'tupo' | 'dujie' | 'heal' | 'zuo' | 'dou' | 'yun' | 'hu' | 'dun' | 'guan' | 'fang' | 'zhuyao';
export type ItemCat = 'gongfa' | 'fabao' | 'dan' | 'cao' | 'fu' | 'special' | 'bracelet';

export type QiStyle = 'qing' | 'mu' | 'huo' | 'bing' | 'jian' | 'lei' | 'tu' | 'mo' | 'fo';
export const QI_STYLES: QiStyle[] = ['qing', 'mu', 'huo', 'bing', 'jian', 'lei', 'tu', 'mo', 'fo'];

export interface Item {
  id: string;
  name: string;
  tier: number;
  cat: ItemCat;
  icon: string;
  source: string;
  flavor: string;
  focus?: Focus;
  mo?: boolean;
  qi?: QiStyle;
  kind?: string;
  effect?: YaoEffect | 'revive' | 'fullheal';
  slots?: number;

  ying?: boolean;
  short?: string;
}

export interface QiyuEffects {
  shane?: number;
  lingshi?: number;
  xiuweiHours?: number;
  item?: { type: 'cao' | 'fu' | 'dan' | 'fabao' | 'gongfa'; tierOffset: number; path?: boolean } | null;
  hurt?: boolean;
}
export interface QiyuOutcome {
  weight: number;
  text: string;
  effects?: QiyuEffects;
}
export interface QiyuOption {
  label: string;
  kind: 'shan' | 'e' | 'none';
  outcomes: QiyuOutcome[];
}
export interface QiyuEvent {
  id: string;
  title: string;
  text: string;
  minRealm: number;
  weight?: number;
  options: QiyuOption[];
}
export interface WenxinQuestion {
  id: string;
  text: string;
  options: { label: string; shan: number; gang: number; dong: number; qing: number }[];
}
export interface MijingContent {
  prefix: string[];
  place: string[];
  suffix: string[];
  specials: { name: string; source: string; grade: number }[];
  gradeText: Record<string, string[]>;
}
export type Texts = Record<string, unknown> & {
  zuo: string[];
  collect: string[];
  full: string[];
  errors: Record<string, string>;
  encounter: Record<string, string[]>;
};

interface RawCommon {
  id: string;
  name: string;
  tier: number;
  source: string;
  flavor: string;
  icon: string;
}

export const GONGFA: Item[] = (gongfaRaw as (RawCommon & { focus: Focus; mo: boolean; qi: QiStyle })[]).map((x) => ({
  ...x,
  cat: 'gongfa' as const,
}));
export const FABAO: Item[] = (fabaoRaw as (RawCommon & { kind: string; qi: QiStyle })[]).map((x) => ({ ...x, cat: 'fabao' as const }));

export function fabaoRole(x: Item): FabaoRole {
  return FABAO_ROLE[x.kind ?? ''] ?? 'gong';
}

export const QI_NAME: Record<QiStyle, string> = { qing: '清', mu: '木', huo: '火', bing: '冰', jian: '剑', lei: '雷', tu: '土', mo: '魔', fo: '佛' };
export const YAO: Item[] = (yaoRaw as (RawCommon & { type: YaoType; effect: YaoEffect })[]).map((x) => ({
  id: x.id,
  name: x.name,
  tier: x.tier,
  source: x.source,
  flavor: x.flavor,
  icon: x.icon,
  effect: x.effect,
  cat: x.type,
}));

export const BRACELET_NAMES = ['旧皮袋', '粗布储物袋', '青丝储物袋', '云锦储物袋', '紫霄储物袋', '乾坤储物袋'] as const;
const BRACELET_FLAVOR = [
  '铁匠铺旁的皮匠随手缝的口袋，内里衬着半道阵纹。针脚粗，磨得肩头发红，东西倒是丢不了。',
  '粗布缝成，口子用青藤束着，戴久了会长出一两片新叶。山里的散修人手一只，图它不怕水。',
  '青丝织就的袋子，里头隐着一层水光，摇一摇，听得见东西轻轻碰着。',
  '云锦的袋面绣了一道浪，据说是照着东海的潮头绣的。夜里贴着耳朵，有涛声。',
  '紫气在袋子里绕着走，从不停下。带它的人，走路都轻了几分。',
  '袋子不大，里面却像另有一方天地。有人往里放了一座小院，后来就再没找着门。',
] as const;
export const SPECIALS: Item[] = [
  {
    id: 'lunhui_zhu',
    name: '轮回珠',
    tier: 4,
    cat: 'special',
    icon: 'misc_lunhui',
    source: '原创',
    flavor: '珠子里映着一个人影，看久了，会发觉那是自己。它只亮一回，亮过便碎了。',
    effect: 'revive',
  },
  {
    id: 'jiuzhuan_jindan',
    name: '九转金丹',
    tier: 4,
    cat: 'special',
    icon: 'misc_jiuzhuan',
    source: '西游记',
    flavor: '兜率宫里的炉火烧了九转才出一炉。丹色金黄，凑近了闻，竟是新米的香。',
    effect: 'fullheal',
  },
  ...BRACELET_NAMES.map((name, t) => ({
    id: `bracelet_${t}`,
    name,
    tier: t,
    cat: 'bracelet' as const,
    icon: `bracelet_${t}`,
    source: '原创',
    flavor: BRACELET_FLAVOR[t] as string,
    slots: BRACELET_SLOTS[t] as number,
  })),
];

export const STORY_YAO: Item[] = [
  { id: 'cao_zhitongsan', name: '止痛散', tier: 0, cat: 'cao', effect: 'heal', icon: 'cao_fuling', source: '原创', flavor: '你照着旧方子，替张铁配的那一味。磨得极细，用温水化开，喝下去，疼便慢慢退了。' },
  { id: 'fu_chanxiangsi', name: '缠香丝', tier: 0, cat: 'fu', effect: 'dou', icon: 'fu_dou_1', source: '原创', flavor: '丝线似的毒，色如浅茶，一丝气味也闻不出。解药的方子，只有下毒的人才配得出。' },

  ...(storyItemsRaw as Item[]),
];

export const YIN_ITEM_IDS: ReadonlySet<string> = new Set((storyItemsRaw as { id: string; yin?: boolean }[]).filter((x) => x.yin).map((x) => x.id));

export const ZHU_SKEL_ITEMS: Item[] = ((zhuxianRaw as unknown as { skel_items?: Item[] }).skel_items ?? []).map((x) => ({ ...x, source: x.source ?? '原创' }));

export const YING_ITEM_IDS: ReadonlySet<string> = new Set(ZHU_SKEL_ITEMS.filter((x) => x.ying).map((x) => x.id));
export const STORY_YAO_IDS: ReadonlySet<string> = new Set([...STORY_YAO, ...ZHU_SKEL_ITEMS].map((x) => x.id));

export const DAN5: Item[] = dan5Raw as Item[];
export const DAN5_IDS: ReadonlySet<string> = new Set(DAN5.map((x) => x.id));

export const KEEP_SELL_IDS: ReadonlySet<string> = new Set([...ZHU_SKEL_ITEMS.map((x) => x.id), ...(storyItemsRaw as { id: string }[]).map((x) => x.id), ...STORY_YAO.map((x) => x.id), ...DAN5.map((x) => x.id)]);
export const ALL_ITEMS: Item[] = [...GONGFA, ...FABAO, ...YAO, ...STORY_YAO, ...ZHU_SKEL_ITEMS, ...DAN5, ...SPECIALS];
export const ITEMS = new Map<string, Item>(ALL_ITEMS.map((x) => [x.id, x]));
if (ITEMS.size !== ALL_ITEMS.length) {
  const seen = new Set<string>();
  const dup = ALL_ITEMS.filter((x) => (seen.has(x.id) ? true : (seen.add(x.id), false))).map((x) => x.id);
  throw new Error(`内容表 id 重复: ${dup.slice(0, 5).join(',')}`);
}

export const YAO_MOVED = yaoMovedRaw as Record<string, string>;

export function canon(id: string): string {
  return YAO_MOVED[id] ?? id;
}

export function findItem(id: string): Item | undefined {
  return ITEMS.get(canon(id));
}
export function item(id: string): Item {
  const x = ITEMS.get(canon(id));
  if (!x) throw new Error(`未知物品 ${id}`);
  return x;
}

export const QIYU: QiyuEvent[] = qiyuRaw as QiyuEvent[];

export interface QiyuAfter {
  title: string;
  text: string;

  options: { label: string; outcomes: QiyuOutcome[] }[];
}
export const QIYU_AFTER = qiyuAfterRaw as unknown as Record<string, Partial<Record<'shan' | 'e', QiyuAfter>>>;
export const WENXIN: WenxinQuestion[] = wenxinRaw as WenxinQuestion[];

export interface InheritMaster {
  id: string;
  name: string;
  qi: QiStyle;
  xinxing: Xinxing;
  cave: string;
  text: string;
}
export const INHERIT_MASTERS: InheritMaster[] = inheritRaw as InheritMaster[];
export const MIJING: MijingContent = mijingRaw as MijingContent;
export const TEXTS: Texts = textsRaw as unknown as Texts;
export interface YouliStory {
  id: string;
  band: number;
  title: string;
  text: string;

  gives?: 'cao' | 'fu';

  keep?: string;
}
export const YOULI: YouliStory[] = youliRaw as YouliStory[];

export type Camp3 = 'zheng' | 'mo' | 'san';
export type StageKind = 'beast' | 'array' | 'trap' | 'herb' | 'heart' | 'npc' | 'boon';

export type OptTag = 'safe' | 'bold' | 'shan' | 'e';
export interface StageOption {
  label: string;
  tag: OptTag;
  win: string;
  scrape: string;
  fail: string;
}
export interface StageDef {
  id: string;
  kind: StageKind;
  title: string;
  text: string;
  layers?: number[];
  camp?: Camp3 | null;
  npc?: string;
  win?: string;
  scrape?: string;
  fail?: string;
  options?: StageOption[];
  draft?: boolean;
}
export interface BossDef {
  name: string;
  text: string;
  win: string;
  repelled: string;
  fail: string;
}
export interface RealmLayer {
  name: string;
  text: string;
  boss: BossDef;
  treasures: string[];
}
export type LootTheme = 'gongfa' | 'fabao' | 'dan' | 'cao' | 'fu' | 'lingshi';
export interface MiRealm {
  id: string;
  name: string;
  source: string;
  camp: Camp3 | null;
  qi: QiStyle;
  loot: LootTheme;
  art: string;
  tagline: string;
  layers: RealmLayer[];
  stages: StageDef[];
  draft?: boolean;
}
export const MI_REALMS: MiRealm[] = mijing5Raw as MiRealm[];
export const STAGES5: StageDef[] = stages5Raw as StageDef[];

export const GENERIC_STAGES: StageDef[] = STAGES5.filter((s) => s.id.startsWith('g_') && s.kind !== 'boon');
export const BOON_STAGES: StageDef[] = STAGES5.filter((s) => s.kind === 'boon');
export const NPC_STAGES: StageDef[] = STAGES5.filter((s) => s.id.startsWith('c_'));

export const NPC_EVENTS: StageDef[] = npcStagesRaw as StageDef[];

export const STORY_REALMS: MiRealm[] = ((zhuxianRaw as unknown as { new_realms?: MiRealm[] }).new_realms ?? []) as MiRealm[];
export const STAGE_BY_ID = new Map<string, StageDef>([...MI_REALMS.flatMap((r) => r.stages), ...STORY_REALMS.flatMap((r) => r.stages), ...STAGES5, ...NPC_EVENTS].map((s) => [s.id, s]));
export function miRealm(id: string): MiRealm | undefined {
  return MI_REALMS.find((r) => r.id === id) ?? STORY_REALMS.find((r) => r.id === id);
}
export const LOOT_THEME_NAME: Record<LootTheme, string> = { gongfa: '功法', fabao: '法宝', dan: '丹药', cao: '灵草', fu: '符箓', lingshi: '灵石' };
export const CAMP3_NAME: Record<Camp3, string> = { zheng: '正道', mo: '魔道', san: '散修' };

export interface Renshe {
  id: string;
  xinxing: string;
  dong: number;
  qing: number;
  name: string;
  motto: string;
  desc: string;
  dao: string;
  match: string;
  clash: string;
  color: string;
}
export const RENSHE: Renshe[] = rensheRaw as Renshe[];
export function rensheOf(id: string): Renshe | undefined {
  return RENSHE.find((r) => r.id === id);
}

export const STORY_ONLY_GONGFA: ReadonlySet<string> = new Set(['gf_chang_chun_zhengben']);

export const STARTER_GONGFA: Item =
  GONGFA.find((x) => x.id === 'gf_chang_chun_gong') ??
  GONGFA.find((x) => x.tier === 0 && x.focus === 'zuo' && !x.mo) ??
  (() => {
    throw new Error('内容表里没有灰品打坐功法');
  })();

const starter = (name: string, mo: boolean): Item =>
  GONGFA.find((x) => x.name === name && x.tier === 0 && x.focus === 'zuo' && x.mo === mo) ??
  GONGFA.find((x) => x.tier === 0 && x.focus === 'zuo' && x.mo === mo) ??
  (() => {
    throw new Error(`内容表里没有凡品打坐${mo ? '魔功' : '功法'}`);
  })();
export const STARTER_ZHENG: Item = starter('抱朴坐忘诀', false);
export const STARTER_MO_LEAN: Item = starter('魔心诀', true);
export const STARTER_MO: Item = starter('血饮功', true);

const byCatTier = new Map<string, Item[]>();
for (const x of ALL_ITEMS) {
  if (STORY_YAO_IDS.has(x.id) || DAN5_IDS.has(x.id)) continue;
  const k = `${x.cat}:${x.tier}`;
  const arr = byCatTier.get(k) ?? [];
  arr.push(x);
  byCatTier.set(k, arr);
}
export function itemsOf(cat: ItemCat, tier: number, filter?: (x: Item) => boolean): Item[] {
  const arr = byCatTier.get(`${cat}:${tier}`) ?? [];
  return filter ? arr.filter(filter) : arr;
}

export type Gender = 'm' | 'f';
export type Xinxing = 'jian' | 'ren' | 'kuang' | 'gui';
export const XINXING_NAME: Record<Xinxing, string> = { jian: '剑心', ren: '仁心', kuang: '狂心', gui: '诡心' };
export const XINXING_DESC: Record<Xinxing, string> = {
  jian: '嫉恶如仇，宁折不弯。',
  ren: '温润如玉，见不得人受苦。',
  kuang: '快意恩仇，天地也拘不住。',
  gui: '心思九转，笑里藏针。',
};
export interface Xingxiang {
  id: string;
  gender: Gender;
  xinxing: Xinxing;
  title: string;
}

const XX_TITLES: Record<string, string[]> = {
  m_jian: ['白衣剑修', '青衫剑客', '玄衣剑仙', '灰袍剑隐', '蓝衫少年', '金冠剑君'],
  f_jian: ['白衣剑仙', '青衣女侠', '红绫剑修', '墨衣剑姬', '雪发剑灵', '黄衫少女'],
  m_ren: ['青衫书生', '杏林医修', '抱琴散人', '白眉道人', '布衣僧人', '持卷先生'],
  f_ren: ['素手医仙', '抚琴仙子', '莲冠女冠', '采药少女', '鹤氅仙姑', '桃花仙子'],
  m_kuang: ['醉卧狂生', '断岳刀客', '赤发魔修', '虎皮蛮修', '白发狂刀', '金甲战修'],
  f_kuang: ['红衣魔女', '玄衣刀客', '赤练仙子', '紫电雷女', '蛮荒猎女', '金环女将'],
  m_gui: ['紫衣公子', '白发鬼修', '银面客', '黑袍阴师', '青面书吏', '红衣妖僧'],
  f_gui: ['狐裘妖女', '黑纱女子', '银冠蛊女', '白衣幽女', '青蛇妖姬', '牵丝傀师'],
};
export const XINGXIANG: Xingxiang[] = Object.entries(XX_TITLES).flatMap(([k, titles]) => {
  const [g, xx] = k.split('_') as [Gender, Xinxing];
  return titles.map((title, i) => ({ id: `${g}_${xx}_${i + 1}`, gender: g, xinxing: xx, title }));
});

export interface ZhuPage {
  img: string;
  lines: string[];
}

export interface ZhuText {
  name: string;
  todo: string;
  tip: string;

  by?: string;
  intro?: ZhuPage[];

  picks?: Record<string, { label: string; after: string[]; mark?: string }>;
  paths?: Record<string, { label: string; intro: ZhuPage[]; win: string[]; lose: string[]; got: string[] }>;
  done?: string[];
  [k: string]: unknown;
}
export interface SectText {
  pitch: string;
  place: string;
  feature: string;
  join: string[];
  kanxiang: string;
  expel: string[];
}

export const ZHU_SKEL = ((zhuxianRaw as unknown as { skel?: Record<string, SkelStepRaw[]> }).skel ?? {}) as Record<string, SkelStepRaw[]>;

export const ZHUJI_COMMON = ((zhuxianRaw as unknown as { zhuji_common?: Partial<ZhuText> }).zhuji_common ?? {}) as Partial<ZhuText>;
export interface SkelReward {
  lingshi?: number;
  xiuweiHours?: number;
  item?: string;
  itemN?: number;
  dan?: number;
  chong?: number;

  cost?: { lingshi?: number };
  got?: Record<string, string>;
  lose?: { from?: string[]; item?: string; chenghao?: string };
}

export interface SkelStepRaw {
  id: string;
  seg: string;
  level: number;
  at?: number;
  open?: string[];
  goal: { kind: string; [k: string]: unknown };
  picks?: Record<string, SkelReward & { shane?: number; hurt?: boolean; flag?: Record<string, number>; if?: Record<string, string[]> }>;
  if?: Record<string, string[]>;
  give?: Record<string, number>;
  reward?: SkelReward;
  rewardBy?: { by: string; [choice: string]: unknown } | { by: string; [choice: string]: unknown }[];
  flag?: Record<string, number>;
  danOut?: string;
}

export const RENSHE_MO = ((zhuxianRaw as unknown as { renshe_mo?: Record<string, { name: string; motto: string; desc: string; dao: string }> }).renshe_mo ?? {}) as Record<string, { name: string; motto: string; desc: string; dao: string }>;
export const ZHU_TEXT = (zhuxianRaw as unknown as { steps: Record<string, ZhuText> }).steps;

export const ZHU_IMG_FALLBACK = ((zhuxianRaw as unknown as { img_fallback?: Record<string, string> }).img_fallback ?? {}) as Record<string, string>;

export const ZHU_AHEAD = ((zhuxianRaw as unknown as { ahead?: Record<string, string> }).ahead ?? {}) as Record<string, string>;

export interface ChapterCard {
  name: string;
  goal?: string;

  goals?: Record<string, string>;
}
export const CH1_CARD: ChapterCard = (zhuxianRaw as unknown as { chapter1?: ChapterCard }).chapter1 ?? { name: '七玄门' };
export const SECT_CHAPTERS = ((zhuxianRaw as unknown as { chapters?: Record<string, Record<string, ChapterCard>> }).chapters ?? {}) as Record<string, Record<string, ChapterCard>>;

export interface XuanCard {
  de: string;
  xian: string;
  dan: string;
  wang: string;
  ledger: string;
}
export const XUAN_CARDS = ((zhuxianRaw as unknown as { xuanzong_cards?: Record<string, XuanCard> }).xuanzong_cards ?? {}) as Record<string, XuanCard>;
export const SECT_TEXT = (zhuxianRaw as unknown as { sects: Record<string, SectText> }).sects;

export const SECT_MASTERS = (zhuxianRaw as unknown as { npcs: { id: string; name: string; identity: string; bio: string; motto: string }[] }).npcs;

export interface ShimenBlock {
  ranks: string[];
  up: string[];
  tasks: Record<string, { say: string; done: string }>;
}
export const SHIMEN_TEXT = shimenRaw as unknown as { hints: Record<string, string>; default: ShimenBlock; sects: Record<string, ShimenBlock> };

export interface QuanfuPlace {
  id: string;
  name: string;
  boss: string;
  kind: string;
  open: string[];
  win: string[];
  helper: string[];

  kill?: string[];
  last: string;

  cai: { name: string; flavor: string };
}
export const QUANFU_TEXT = quanfuRaw as unknown as {
  places: QuanfuPlace[];
  moves: Record<'chong' | 'xi' | 'xu', { name: string; hint: string }>;
  stances: Record<'qiang' | 'you' | 'shou', { name: string; hint: string }>;
  helpers: string[];
  ending: { players: string; last: string; helpers: string };
};

export type SideRaw = Record<string, any>;
export const SIDE_TEXT = sideRaw as unknown as { order: string[]; lines: SideRaw[] };
