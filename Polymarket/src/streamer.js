const WebSocket = require('ws');

// Polymarket WebSocket endpoint
const WS_URL = 'wss://ws-subscriptions-clob.polymarket.com/ws/market';

function startStreamer(assetIds, onEvent) {
    const ws = new WebSocket(WS_URL);

    ws.on('open', () => {
        console.log('Connected to Polymarket WebSocket');
        
        // Subscribe to assets
        const subMsg = {
            assets_ids: assetIds,
            type: 'market'
        };
        ws.send(JSON.stringify(subMsg));
    });

    ws.on('message', (data) => {
        const msg = JSON.parse(data);
        if (onEvent) onEvent(msg);
    });

    ws.on('error', (err) => {
        console.error('WS Error:', err);
    });

    ws.on('close', () => {
        console.log('WS Connection closed. Reconnecting...');
        setTimeout(() => startStreamer(assetIds, onEvent), 5000);
    });
}

module.exports = { startStreamer };
