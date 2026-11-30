export type Boon = 'dou' | 'hu' | 'yao' | 'yuan' | 'zhen' | 'ming' | 'sha' | 'du' | 'huo' | 'hun' | 'su' | 'duo';
export const SECT_SIDE: Record<string, 'zheng' | 'mo'> = {
  qingyun: 'zheng',
  tianyin: 'zheng',
  huangfeng: 'zheng',
  yanyue: 'zheng',
  xinggong: 'zheng',
  lingxi: 'zheng',
  guiwang: 'mo',
  wandu: 'mo',
  hehuan: 'mo',
  guiling: 'mo',
  liudao: 'mo',
  kaoshan: 'mo',
  xuexi: 'mo',
};
export const SECT_BOON_OF: Record<string, Boon> = {
  qingyun: 'dou',
  tianyin: 'hu',
  huangfeng: 'yao',
  yanyue: 'yuan',
  xinggong: 'zhen',
  lingxi: 'ming',
  guiwang: 'sha',
  wandu: 'du',
  hehuan: 'huo',
  guiling: 'hun',
  liudao: 'su',
  kaoshan: 'duo',
  xuexi: 'duo',
};

export const hasBoon = (p: { sect?: string }, b: Boon): boolean => !!p.sect && SECT_BOON_OF[p.sect] === b;
