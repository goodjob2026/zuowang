import { CAIQI_AVG_MULT, CAIQI_BATCH_MAX, CAIQI_BURST, CAIQI_MINUTES_LIANQI, CAIQI_OLD, CAIQI_PER_HOUR, CAIQI_PER_SEC, CAIQI_POOL, CAIQI_POOL_LATER, CAIQI_POOL_MINUTES_LATER, CAIQI_TUNE, CAIQI_WU_CHANCE, CAIQI_WU_MULT, CAIQI_ZHOU, CAIQI_ZHOU_MULT, FIX4_TUNE, HOUR, ZHONG_POOL_PCT, ZHONG_POOL_PCT_V3, need } from './config.ts';
import type { GameEvent } from './events.ts';
import { type Player, autoLevel, awayAt, gateOf, healthyRate, markGateFull, realmOf, statusAt, zhongOn } from './player.ts';
import type { Rng } from './rng.ts';

export const caiqiPool = (p: Player): number => {
  const lian = realmOf(p.level) === 0;
  if (CAIQI_TUNE.legacy) return lian ? CAIQI_OLD.pool : CAIQI_OLD.poolLater;
  return lian ? CAIQI_POOL : CAIQI_POOL_LATER;
};

export const caiqiPerHour = (p: Player): number => (CAIQI_TUNE.legacy ? caiqiPool(p) / CAIQI_OLD.refillHours : CAIQI_PER_HOUR);

export function caiqiUnit(p: Player, now: number): number {
  const lian = realmOf(p.level) === 0;
  const old = CAIQI_TUNE.legacy;
  const mins = lian ? (old ? CAIQI_OLD.minLianqi : CAIQI_MINUTES_LIANQI) : old ? CAIQI_OLD.minLater : CAIQI_POOL_MINUTES_LATER / (CAIQI_POOL_LATER * CAIQI_AVG_MULT);
  const u = (healthyRate(p, now) * mins) / 60;

  if (!zhongOn(p)) return u;
  if (old) return Math.max(u, ((FIX4_TUNE.step ? CAIQI_OLD.zhongPct4 : CAIQI_OLD.zhongPct) * need(p.level)) / CAIQI_OLD.zhongEq);
  return Math.max(u, (ZHONG_POOL_PCT * need(p.level)) / (CAIQI_POOL_LATER * CAIQI_AVG_MULT));
}

export function caiqiAt(p: Player, now: number): { left: number; n: number; tok: number; frac: number } {
  const c = p.caiqi;
  const cap = caiqiPool(p);
  if (!c) return { left: cap, n: 0, tok: CAIQI_BURST, frac: 0 };
  const fin = (x: unknown, d: number): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
  const at = Math.min(fin(c.at, now), now);
  const tokAt = Math.min(fin(c.tokAt, now), now);
  const left0 = Math.max(0, Math.min(cap, fin(c.left, cap)));

  const left = Math.min(cap, left0 + ((now - at) / HOUR) * caiqiPerHour(p));
  const tok = Math.min(CAIQI_BURST, Math.max(0, fin(c.tok, CAIQI_BURST)) + ((now - tokAt) / 1000) * CAIQI_PER_SEC);
  return { left, n: Math.max(0, Math.floor(fin(c.n, 0))) % CAIQI_ZHOU, tok, frac: Math.min(0.999999, Math.max(0, fin(c.frac, 0))) };
}

export function caiqiFullAt(p: Player, now: number): number | null {
  const cap = caiqiPool(p);
  const left = caiqiAt(p, now).left;
  if (left >= cap - 1e-9) return null;
  return Math.ceil(now + ((cap - left) / caiqiPerHour(p)) * HOUR);
}

export function caiqiBlock(p: Player, now: number): string | null {
  if (p.needRebirth) return '此身已殒';
  if (statusAt(p, now) === 'dying') return '你重伤濒死，提不起一口气';
  if (p.stay || awayAt(p, now)) return '你人不在洞府';
  return null;
}

export function caiqi(p: Player, clicks: number, now: number, rng: Rng): GameEvent[] {
  const why = caiqiBlock(p, now);
  if (why) throw new Error(why);
  const st = caiqiAt(p, now);
  const want = Number.isFinite(clicks) ? Math.max(0, Math.min(CAIQI_BATCH_MAX, Math.floor(clicks))) : 0;
  const unit = caiqiUnit(p, now);
  const room = gateOf(p.level) >= 0 ? Math.max(0, need(p.level) - p.xiuwei) : Number.POSITIVE_INFINITY;

  if (room <= 0) {
    p.activeAt = now;
    return [{ kind: 'caiqi', clicks: 0, dropped: want, gain: 0, zhou: 0, wu: 0, dry: 0, slow: 0, left: Math.floor(st.left), n: st.n, full: true }];
  }

  const ok = Math.min(want, Math.floor(st.tok), Math.floor(st.left));
  const dry = Math.min(want, Math.floor(st.tok)) - ok;
  const slow = want - Math.min(want, Math.floor(st.tok));
  let n = st.n;
  let gain = st.frac;
  let zhou = 0;
  let wu = 0;
  for (let i = 0; i < ok; i++) {
    let m = 1;
    n += 1;
    if (n >= CAIQI_ZHOU) {
      n = 0;
      zhou += 1;
      m *= CAIQI_ZHOU_MULT;
    }
    if (rng.nextFloat() < CAIQI_WU_CHANCE) {
      wu += 1;
      m *= CAIQI_WU_MULT;
    }
    gain += unit * m;
  }
  const left = st.left - ok;
  p.caiqi = { left, at: now, n, tok: st.tok - ok, tokAt: now, frac: 0 };
  p.activeAt = now;
  const add = Math.floor(gain);
  const got = Math.min(add, room);
  if (!CAIQI_TUNE.legacy) p.caiqi.frac = gain - add;
  const ev: GameEvent[] = [{ kind: 'caiqi', clicks: ok, dropped: want - ok, gain: got, zhou, wu, dry, slow, left: Math.floor(left), n, full: got < add }];
  p.xiuwei += got;
  autoLevel(p, ev);
  markGateFull(p, now);
  return ev;
}
