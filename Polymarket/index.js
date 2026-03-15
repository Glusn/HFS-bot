const fs = require('fs');
const express = require('express');
const path = require('path');
const http = require('http');
const { Server } = require('socket.io');
const { startStreamer } = require('./src/streamer');
const { findCurrentBtc5MinMarket } = require('./src/discovery');
const { analyzeArbitrage } = require('./src/analyzer');
const { executeArbTrade } = require('./src/trader');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = 3000;

app.use(express.static(path.join(__dirname, 'dashboard')));

let currentMarketTokens = [];
let currentMarketQuestion = "Waiting for market discovery...";
let currentMarketSlug = "";

// Mock orderbooks
let yesBook = { asks: [] };
let noBook = { asks: [] };

app.get('/api/status', (req, res) => {
    res.json({ status: 'running', markets: currentMarketTokens.length, question: currentMarketQuestion, slug: currentMarketSlug });
});

const { ethers } = require('ethers');
const rpcUrl = "https://polygon-mainnet.g.alchemy.com/v2/gGNzCjvn4sw9Zp-AZmJb7";
const address = "0x443eaCe062dC682D7084C8ad1785671877013584";
const usdcEAddress = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174";

const historyFile = path.join(__dirname, 'balance_history.json');
if (!fs.existsSync(historyFile)) {
    // Init history with start balance of 20.59
    fs.writeFileSync(historyFile, JSON.stringify([{ time: Date.now(), balance: 20.59 }]));
}

app.get('/api/history', (req, res) => {
    try {
        const data = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
        res.json(data);
    } catch (e) {
        res.json([]);
    }
});

app.get('/api/balance', async (req, res) => {
    try {
        const provider = new ethers.JsonRpcProvider(rpcUrl);
        const abi = ["function balanceOf(address owner) view returns (uint256)"];
        const usdcE = new ethers.Contract(usdcEAddress, abi, provider);
        const balE = await usdcE.balanceOf(address);
        const balance = parseFloat(ethers.formatUnits(balE, 6));
        
        // Log history periodically
        try {
            const history = JSON.parse(fs.readFileSync(historyFile, 'utf8'));
            const lastEntry = history[history.length - 1];
            // Only add if balance changed or it's been 5 mins
            if (balance !== lastEntry.balance || (Date.now() - lastEntry.time) > 300000) {
                history.push({ time: Date.now(), balance });
                fs.writeFileSync(historyFile, JSON.stringify(history));
            }
        } catch (err) {}
        
        res.json({ balance: balance.toFixed(2) });
    } catch (e) {
        res.status(500).json({ error: e.message, balance: "0.00" });
    }
});

io.on('connection', (socket) => {
    console.log('Dashboard connected to websocket stream');
});

server.listen(PORT, '0.0.0.0', async () => {
    console.log(`Heiki Dashboard running at http://localhost:${PORT}`);
    
    // Initial Discovery
    console.log("Running initial market discovery...");
    const market = await findCurrentBtc5MinMarket();
    if (market && market.yesToken && market.noToken) {
        currentMarketTokens = [market.yesToken, market.noToken];
        currentMarketQuestion = market.question;
        currentMarketSlug = market.slug;
        console.log(`Starting Polymarket Streamer for ${currentMarketQuestion}...`);
        let isTrading = false;
        startStreamer(currentMarketTokens, async (event) => {
            // Very simplified book update (in reality we need to build full book)
            if (event.asset_id === currentMarketTokens[0] && event.asks) yesBook.asks = event.asks;
            if (event.asset_id === currentMarketTokens[1] && event.asks) noBook.asks = event.asks;
            
            if (yesBook.asks.length && noBook.asks.length) {
                const arb = analyzeArbitrage(yesBook, noBook, currentMarketQuestion);
                if (arb) {
                    io.emit('arb_detected', {
                        market: currentMarketQuestion,
                        cost: arb.combinedCost,
                        profit: arb.profit,
                        yesPrice: arb.yesPrice,
                        noPrice: arb.noPrice
                    });
                    
                    if (arb.isTrueArb && !isTrading) {
                        isTrading = true;
                        try {
                            const provider = new ethers.JsonRpcProvider(rpcUrl);
                            const usdcE = new ethers.Contract(usdcEAddress, ["function balanceOf(address owner) view returns (uint256)"], provider);
                            const balE = await usdcE.balanceOf(address);
                            const currentBalance = parseFloat(ethers.formatUnits(balE, 6));
                            
                            const result = await executeArbTrade(rpcUrl, null, arb, currentBalance, currentMarketTokens[0], currentMarketTokens[1]);
                            
                            if (result && result.status === 'live_success') {
                                io.emit('trade_success', { cost: arb.combinedCost });
                            }
                        } catch (err) {
                            console.error("Trade execution error:", err.message);
                        }
                        setTimeout(() => { isTrading = false; }, 2000); // Cooldown
                    }
                }
            }
        });
    } else {
        console.log("No active 5m market found right now. Will retry later.");
    }
    
    // Set up interval to discover new markets every 5 minutes (or 1 min checks)
    setInterval(async () => {
        const newMarket = await findCurrentBtc5MinMarket();
        if (newMarket && newMarket.yesToken && newMarket.noToken && newMarket.question !== currentMarketQuestion) {
            currentMarketTokens = [newMarket.yesToken, newMarket.noToken];
            currentMarketQuestion = newMarket.question;
            currentMarketSlug = newMarket.slug;
            console.log(`[DISCOVERY] Switching stream to new market: ${currentMarketQuestion}`);
            
            yesBook = { asks: [] };
            noBook = { asks: [] };
            
            let isTrading = false;
            // Restart streamer with new tokens
            startStreamer(currentMarketTokens, async (event) => {
                if (event.asset_id === currentMarketTokens[0] && event.asks) yesBook.asks = event.asks;
                if (event.asset_id === currentMarketTokens[1] && event.asks) noBook.asks = event.asks;
                
                if (yesBook.asks.length && noBook.asks.length) {
                    const arb = analyzeArbitrage(yesBook, noBook, currentMarketQuestion);
                    if (arb) {
                        io.emit('arb_detected', {
                            market: currentMarketQuestion,
                            cost: arb.combinedCost,
                            profit: arb.profit,
                            yesPrice: arb.yesPrice,
                            noPrice: arb.noPrice
                        });

                        if (arb.isTrueArb && !isTrading) {
                            isTrading = true;
                            try {
                                const provider = new ethers.JsonRpcProvider(rpcUrl);
                                const usdcE = new ethers.Contract(usdcEAddress, ["function balanceOf(address owner) view returns (uint256)"], provider);
                                const balE = await usdcE.balanceOf(address);
                                const currentBalance = parseFloat(ethers.formatUnits(balE, 6));
                                
                                const result = await executeArbTrade(rpcUrl, null, arb, currentBalance, currentMarketTokens[0], currentMarketTokens[1]);
                                
                                if (result && result.status === 'live_success') {
                                    io.emit('trade_success', { cost: arb.combinedCost });
                                }
                            } catch (err) {
                                console.error("Trade execution error:", err.message);
                            }
                            setTimeout(() => { isTrading = false; }, 2000); // Cooldown
                        }
                    }
                }
            });
        }
    }, 5000); 
});
