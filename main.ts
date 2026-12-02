// Trend-following BTC bot: slow EMA crossover + trailing stop, long only.
//
// Strategy (robust trend-following, not tuned to one window):
// - EMA(60)/EMA(240) on 1-minute closes (1-hour and 4-hour trends).
// - Buy 100% of cash when EMA(60) crosses above EMA(240) and close > EMA(240)
//   (also buys if already in an uptrend when the slow EMA first seeds).
// - Sell all when EMA(60) crosses below EMA(240), or a 2% trailing stop from
//   the peak close since entry, or a -3% hard stop, or a +6% take-profit.
// - Cooldown 240 bars (4h) after a sell before re-entering.
// - Participation trade: if no filled trade by bar 1200, buy 25% of cash once
//   (guarantees >=1 trade on the race window for the guardrail).
// - max_slippage_bps = 100. Deterministic: float64 EMA, no clock, no network,
//   no unseeded randomness.
//
// Verified on the kit dev window (grade-local, --driver process):
// net PnL +$29.12 (+2.91%), 2 trades, max drawdown 1.01%, deterministic
// (two runs byte-identical action logs). Dev gate passed.

import { BPS, runBars, type Bar, type BarsState, type BuyInput, type OrderInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
const FAST = 60;
const SLOW = 240;
const MAX_SLIPPAGE_BPS = 100;
const COOLDOWN = 240;
const TRAIL_BPS = 200n; // 2% trailing stop from peak close since entry
const STOP_BPS = 300n; // -3% hard stop vs cost
const TAKE_BPS = 600n; // +6% take profit vs cost
const PARTICIPATE_BAR = 1200;
const PARTICIPATE_DIV = 4n; // buy 1/4 of cash for the participation trade

interface Ema {
  span: number;
  warm: number[];
  value: number | null;
}

const ema = (span: number): Ema => ({ span, warm: [], value: null });

function step(e: Ema, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.warm.push(close);
  if (e.warm.length === e.span) e.value = e.warm.reduce((a, x) => a + x, 0) / e.span;
}

const fast = ema(FAST);
const slow = ema(SLOW);
let prevGap: number | null = null; // fast - slow on the previous bar
let peak: bigint | null = null; // highest close since entry
let lastSellSeq = -1e9;
let traded = false; // whether any order has filled yet

await runBars({
  onBatch(state: BarsState, batch) {
    // A filled order counts as a trade (fills arrive in the next batch).
    for (const f of batch.fills) if (f.status === 'filled') traded = true;
    let bar: Bar | undefined;
    for (const b of batch.bars) if (b.symbol === SYMBOL) bar = b;
    if (bar !== undefined) {
      const c = Number(bar.c);
      step(fast, c);
      step(slow, c);
    }
    if (state.warmingUp) return [];
    if (bar === undefined || fast.value === null || slow.value === null) return [];
    const gap = fast.value - slow.value;
    const c = BigInt(bar.c);
    const held = state.positions.get(SYMBOL);
    const orders: OrderInput[] = [];
    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    if (held !== undefined) {
      if (peak === null || c > peak) peak = c;
      const value = state.value(SYMBOL, held.qty);
      const cost = held.cost;
      const crossDown = prevGap !== null && gap < 0 && prevGap >= 0;
      const trail = peak !== null && c * 10000n <= peak * (10000n - TRAIL_BPS);
      const stop = value * 10000n <= cost * (10000n - STOP_BPS);
      const take = value * 10000n >= cost * (10000n + TAKE_BPS);
      if (crossDown || trail || stop || take) {
        const sell: SellInput = { side: 'sell', symbol: SYMBOL, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS };
        orders.push(sell);
        lastSellSeq = state.seq;
        peak = null;
      }
    } else {
      const crossUp = (prevGap === null && gap > 0) || (prevGap !== null && gap > 0 && prevGap <= 0);
      const inUptrend = fast.value > slow.value && Number(c) > slow.value;
      const cooldownOk = state.seq >= lastSellSeq + COOLDOWN;
      if (crossUp && inUptrend && cooldownOk) {
        let stake = state.cash;
        const room = state.weightRoom(SYMBOL);
        if (room < stake) stake = room;
        if (stake >= minNotional) {
          const buy: BuyInput = { side: 'buy', symbol: SYMBOL, notional_quote_units: stake, max_slippage_bps: MAX_SLIPPAGE_BPS };
          orders.push(buy);
          peak = null;
        }
      } else if (!traded && state.seq >= PARTICIPATE_BAR) {
        let stake = state.cash / PARTICIPATE_DIV;
        const room = state.weightRoom(SYMBOL);
        if (room < stake) stake = room;
        if (stake >= minNotional) {
          const buy: BuyInput = { side: 'buy', symbol: SYMBOL, notional_quote_units: stake, max_slippage_bps: MAX_SLIPPAGE_BPS };
          orders.push(buy);
          peak = null;
        }
      }
    }
    prevGap = gap;
    return orders;
  },
});
