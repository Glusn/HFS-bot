const { startStreamer } = require('./src/streamer');
const { findCurrentBtc5MinMarket } = require('./src/discovery');
const { analyzeArbitrage } = require('./src/analyzer');
const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'dashboard')));

// Global state for Shadow Mode
let activeAssets = { yes: '', no: '' };
let lastBooks = { yes: { bids: [], asks: [] }, no: { bids: [], asks: [] } };
let lastMarketId = '';

const fs = require('fs');

// Virtual Wallet State
let virtualWallet = {
    balance: 20.0,
    totalProfit: 0.0,
    tradesCount: 0
};

const walletLogFile = path.join(__dirname, 'virtual_wallet.json');
if (!fs.existsSync(walletLogFile)) {
    fs.writeFileSync(walletLogFile, JSON.stringify(virtualWallet, null, 2));
} else {
    virtualWallet = JSON.parse(fs.readFileSync(walletLogFile, 'utf8'));
}

async function runShadowMode() {
    console.log("--- HEIKI SHADOW MODE ACTIVATED (VIRTUAL $20 BUDGET) ---");
    const logFile = path.join(__dirname, 'arb_opportunities.jsonl');
    console.log(`Log file path: ${logFile}`);
    
    setInterval(async () => {
        const market = await findCurrentBtc5MinMarket();
        if (market && market.id !== lastMarketId) {
            console.log(`New Market Detected: ${market.question}`);
            lastMarketId = market.id;
            activeAssets = { yes: market.yesToken, no: market.noToken };
            
            startStreamer([activeAssets.yes, activeAssets.no], (event) => {
                if (event.event_type === 'book') {
                    if (event.asset_id === activeAssets.yes) {
                        lastBooks.yes = { bids: event.bids, asks: event.asks };
                    }
                    if (event.asset_id === activeAssets.no) {
                        lastBooks.no = { bids: event.bids, asks: event.asks };
                    }
                    
                    const arb = analyzeArbitrage(lastBooks.yes, lastBooks.no, lastMarketId);
                    
                    // Virtual Trading Logic
                    if (arb && arb.isTrueArb) {
                        const tradeCost = Math.min(5.0, virtualWallet.balance); // Still respect $5 circuit breaker
                        if (tradeCost >= 1.0) {
                            const profit = (tradeCost / arb.combinedCost) - tradeCost;
                            
                            virtualWallet.balance += profit;
                            virtualWallet.totalProfit += profit;
                            virtualWallet.tradesCount++;
                            
                            fs.writeFileSync(walletLogFile, JSON.stringify(virtualWallet, null, 2));
                            
                            const logEntry = {
                                timestamp: new Date().toISOString(),
                                market: market.question,
                                action: 'VIRTUAL_TRADE',
                                cost: tradeCost,
                                profit: profit,
                                newBalance: virtualWallet.balance,
                                ...arb
                            };
                            console.log(`[VIRTUAL TRADE] Profit: $${profit.toFixed(4)} | Balance: $${virtualWallet.balance.toFixed(2)}`);
                            fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
                            io.emit('virtual_trade', logEntry);
                        }
                    } else if (arb) {
                        // Regular logging for tight spreads
                        const logEntry = {
                            timestamp: new Date().toISOString(),
                            market: market.question,
                            ...arb
                        };
                        fs.appendFileSync(logFile, JSON.stringify(logEntry) + '\n');
                        io.emit('arb_detected', logEntry);
                    }
                }

                io.emit('market_data', event);
            });
        }
    }, 10000);
}

server.listen(3001, () => {
    console.log('Shadow Mode Dashboard: http://localhost:3001');
    runShadowMode();
});
