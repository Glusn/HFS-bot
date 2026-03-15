const { ethers } = require('ethers');
const { ClobClient, OrderType, Side } = require('@polymarket/clob-client');

const RELAYER_API_KEY = '019cf10a-3dad-794d-b0ab-7d053fb29530';
const RELAYER_SIGNER = '0x82b4db9c4de276de19482bd5e4be21da147c26be';
const PK = '0xd3e252c4fe46d9dcb2d6015caa1521661597a6b23b47a111cd8dd6f869fec0c0';
const FUNDER = '0x443eaCe062dC682D7084C8ad1785671877013584';

let clobClient = null;

async function initClient() {
    if (!clobClient) {
        const wallet = new ethers.Wallet(PK);
        const creds = await new ClobClient("https://clob.polymarket.com", 137, wallet).createOrDeriveApiKey();
        // SignatureType 1 is Magic/Email or exported from web3 UI
        clobClient = new ClobClient("https://clob.polymarket.com", 137, wallet, creds, 1, FUNDER);
    }
    return clobClient;
}

async function executeArbTrade(rpcUrl, privateKey, arbSignal, currentBalance, yesToken, noToken) {
    if (currentBalance < 5.0) {
        console.log(`[CIRCUIT BREAKER] Balance ($${currentBalance}) below $5.00 limit. Halting trades.`);
        return { status: 'error', reason: 'balance_too_low' };
    }
    
    console.log(`[TRADE LIVE] Posting FOK Orders via Relayer: Yes@${arbSignal.yesPrice} + No@${arbSignal.noPrice} | Target Cost: ${arbSignal.combinedCost} | Size: ${arbSignal.size.toFixed(2)}`);

    try {
        const client = await initClient();
        console.log("[LIVE] Transmitting signed EIP-712 orders to matching engine...");
        
        // Creating YES order
        const yesOrder = await client.createOrder({
            tokenID: yesToken,
            price: arbSignal.yesPrice,
            side: Side.BUY,
            size: arbSignal.size,
            feeRateBps: 1000,
            nonce: 0
        });

        // Creating NO order
        const noOrder = await client.createOrder({
            tokenID: noToken,
            price: arbSignal.noPrice,
            side: Side.BUY,
            size: arbSignal.size,
            feeRateBps: 1000,
            nonce: 0
        });

        // Post YES order (FOK)
        const respYes = await client.postOrder(yesOrder, OrderType.FOK);
        // Post NO order (FOK)
        const respNo = await client.postOrder(noOrder, OrderType.FOK);
        
        console.log("[LIVE SUCCESS] Orders accepted:", respYes, respNo);

        return {
            status: 'live_success',
            profit_est: arbSignal.profit * arbSignal.size,
            timestamp: Date.now()
        };
    } catch (err) {
        console.error("[LIVE ERROR] Order rejected by exchange:", err.message);
        return { status: 'error', reason: 'api_rejection' };
    }
}

module.exports = { executeArbTrade };
