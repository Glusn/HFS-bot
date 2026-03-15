const axios = require('axios');

/**
 * Discovery Module
 * Automatically finds the current BTC 5-min market and its token IDs.
 */

async function findCurrentBtc5MinMarket() {
    try {
        const now = Math.floor(Date.now() / 1000);
        const currentPeriod = Math.floor(now / 300) * 300;
        const slug = `btc-updown-5m-${currentPeriod}`;
        
        console.log(`Searching for market with slug: ${slug}...`);
        
        // Gamma API to find the market by slug
        const response = await axios.get(`https://gamma-api.polymarket.com/markets?slug=${slug}`);
        
        if (response.data && response.data.length > 0) {
            const market = response.data[0];
            const tokenIds = JSON.parse(market.clobTokenIds);
            
            console.log(`Found Market: ${market.question}`);
            console.log(`Token IDs: Yes=${tokenIds[0]}, No=${tokenIds[1]}`);
            
            return {
                id: market.id,
                slug: slug,
                question: market.question,
                yesToken: tokenIds[0],
                noToken: tokenIds[1],
                endTime: market.endDate
            };
        } else {
            console.log(`Market ${slug} not found yet.`);
            return null;
        }
    } catch (err) {
        console.error('Discovery Error:', err.message);
        return null;
    }
}

module.exports = { findCurrentBtc5MinMarket };
