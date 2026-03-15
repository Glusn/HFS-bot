const { ethers } = require('ethers');

async function checkBalance() {
    const rpcUrl = "https://polygon-mainnet.g.alchemy.com/v2/gGNzCjvn4sw9Zp-AZmJb7";
    const address = "0x443eaCe062dC682D7084C8ad1785671877013584";
    const provider = new ethers.JsonRpcProvider(rpcUrl);

    // MATIC Balance
    const maticBalance = await provider.getBalance(address);
    console.log(`MATIC Balance: ${ethers.formatEther(maticBalance)}`);

    // USDC (Native) Balance
    const usdcNativeAddress = "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359";
    const usdcEAddress = "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174"; // USDC.e often used on Poly
    
    const abi = ["function balanceOf(address owner) view returns (uint256)", "function decimals() view returns (uint8)"];
    
    try {
        const usdcNative = new ethers.Contract(usdcNativeAddress, abi, provider);
        const balNative = await usdcNative.balanceOf(address);
        console.log(`USDC Native Balance: ${ethers.formatUnits(balNative, 6)}`);
    } catch (e) { console.log("USDC Native check failed: " + e.message); }

    try {
        const usdcE = new ethers.Contract(usdcEAddress, abi, provider);
        const balE = await usdcE.balanceOf(address);
        console.log(`USDC.e Balance: ${ethers.formatUnits(balE, 6)}`);
    } catch (e) { console.log("USDC.e check failed: " + e.message); }
}

checkBalance();
