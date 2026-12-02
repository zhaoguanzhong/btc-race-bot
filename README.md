# BTC 24h Trend Bot

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/zhaoguanzhong/btc-race-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/zhaoguanzhong/btc-race-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

A trading bot for [make.fun](https://make.fun/bounty/btc-race-24h-20261201-1800) — the "Race a BTC trading bot live for 24 hours" bounty, $100 in USDC.

Robust slow trend-following, long only, on 1-minute cbBTC closes: EMA(60)/EMA(240) crossover entries, 2% trailing stop, -3% hard stop, +6% take-profit, and a 240-bar (4h) cooldown after a sell to kill whipsaw. A participation trade guarantees at least one trade on the race window. Deterministic: no wall clock, no network, no randomness.

Dev window (local grade): net PnL +$29.12, 2 trades, max drawdown 1.01%.

## Files

- `main.ts` — the bot (TypeScript, speaks agent-fun/bars-replay/v1)
- `vendor/makefun-bars.ts` — the make.fun bars kit (unchanged)
