# Polymarket HFS-Bot Architecture

## Objective
High-Frequency Structural Arbitrage (HFS) on BTC 5-minute contracts.
Leverage real-time orderbook data via WebSockets and execute fast trades via Alchemy RPC.

## Components
1. **Streamer (`src/streamer.js`)**: Connects to Polymarket's `market` WebSocket channel. Listens for `book` and `price_change` events.
2. **Analyzer (`src/analyzer.js`)**: Processes orderbook snapshots. Identifies arbitrage opportunities or structural imbalances.
3. **Trader (`src/trader.js`)**: Signs and sends transactions to the Polygon network using the `clob-client` logic.
4. **Manager (`index.js`)**: Orchestrates the whole flow.

## API Endpoints
- **WebSocket**: `wss://ws-subscriptions-clob.polymarket.com/ws/market`
- **REST**: `https://clob.polymarket.com`

## Data Strategy
- Subscribe to specific BTC 5-min contract `asset_ids`.
- Monitor `best_bid_ask` and `book` updates.
