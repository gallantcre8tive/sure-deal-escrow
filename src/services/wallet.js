// ===== WALLET DATABASE =====
const wallets = {
  USDT: {
    TRC20: "TBxEn1jr6QnpogBsSvKM8yFAvEZioZfmYa",
    ERC20: "0x751B9DdB0a14aeb7607C4CAc0D7F9c5266ADA39E",
    BEP20: "0x751B9DdB0a14aeb7607C4CAc0D7F9c5266ADA39E",
    Solana: "4H5c9hPyfqNcc5MhDyDXySDcAX26hwmFN6b5RRqmit5L"
  },

  BTC: {
    Bitcoin: "bc1q830vrunneuthylm6jy4akn624vqhestu22s9d9"
  },

  ETH: {
    ERC20: "0x751B9DdB0a14aeb7607C4CAc0D7F9c5266ADA39E"
  },

  SOL: {
    Solana: "4H5c9hPyfqNcc5MhDyDXySDcAX26hwmFN6b5RRqmit5L"
  },

  LTC: {
    Litecoin: "ltc1qqcrzru4tgqt4w5ea5a0x0s8ntlnwacs9paaaxy"
  }
};

/**
 * Get deposit address for a currency + network
 * Returns { address, network }
 */
function getDepositAddress(currency, network = null) {
  const curr = currency.toUpperCase();

  if (!wallets[curr]) {
    throw new Error(`Currency not supported: ${currency}`);
  }

  // USDT needs a specific network
  if (curr === 'USDT') {
    if (!network) {
      // Default to TRC20 if none provided
      network = 'TRC20';
    }

    // Normalize network name
    const net = network.toUpperCase() === 'SOLANA' ? 'Solana' : network.toUpperCase();

    if (!wallets.USDT[net]) {
      throw new Error(`USDT network not supported: ${network}`);
    }

    return {
      address: wallets.USDT[net],
      network: net
    };
  }

  // For other currencies, take the first (and usually only) network
  const networkKey = Object.keys(wallets[curr])[0];
  return {
    address: wallets[curr][networkKey],
    network: networkKey
  };
}

/**
 * Legacy helper (kept for compatibility)
 */
function generateWalletAddress(currency, dealId, network = null) {
  const result = getDepositAddress(currency, network);
  return result.address;
}

module.exports = {
  wallets,
  getDepositAddress,
  generateWalletAddress
};