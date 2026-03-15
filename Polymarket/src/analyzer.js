/**
 * Analyzer Module
 * Spotting "Structural Arbitrage" in Polymarket orderbooks.
 * Goal: Find cases where Yes + No < $1.00 to lock in guaranteed profit.
 */

const MAX_BET_PER_ROUND = 5.0; // Circuit Breaker: Max $5 per 5min round
const ARB_THRESHOLD = 0.995; // Trigger trades at $0.995 to cover fees and lock profit
const GLOBAL_STOP_LOSS = 5.0; // Stop ALL trading if wallet balance is under $5

let currentRoundSpent = 0;
let lastRoundId = '';

function analyzeArbitrage(yesBook, noBook, roundId) {
    // Reset circuit breaker if it's a new round
    if (roundId !== lastRoundId) {
        currentRoundSpent = 0;
        lastRoundId = roundId;
    }

    if (!yesBook.asks || !noBook.asks || !yesBook.asks.length || !noBook.asks.length) {
        return null;
    }

    // Sort asks by price ascending (best price first)
    const sortedYesAsks = [...yesBook.asks].sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
    const sortedNoAsks = [...noBook.asks].sort((a, b) => parseFloat(a.price) - parseFloat(b.price));

    const bestYesAsk = parseFloat(sortedYesAsks[0].price);
    const bestNoAsk = parseFloat(sortedNoAsks[0].price);
    
    const combinedCost = bestYesAsk + bestNoAsk;

    // Structural Arbitrage: Buy both for less than ARB_THRESHOLD
    // Shadow Mode Threshold: 1.05
    if (combinedCost <= 1.05) { 
        
        const isTrueArb = combinedCost <= ARB_THRESHOLD;
        const profit = 1 - combinedCost;
        // Limit trade size to what's available or our max per round
        const availableSize = Math.min(parseFloat(sortedYesAsks[0].size), parseFloat(sortedNoAsks[0].size), (MAX_BET_PER_ROUND - currentRoundSpent) / combinedCost);
        
        if (availableSize < 0.1) return null; // Log reasonable sizes only

        return {
            type: isTrueArb ? 'STRUCTURAL_ARB' : 'TIGHT_SPREAD_LOG',
            combinedCost,
            profit,
            isTrueArb,
            yesPrice: bestYesAsk,
            noPrice: bestNoAsk,
            size: availableSize,
            confidence: 1.0
        };
    }

    return null;
}

function recordTrade(cost) {
    currentRoundSpent += cost;
}

module.exports = { analyzeArbitrage, recordTrade };
