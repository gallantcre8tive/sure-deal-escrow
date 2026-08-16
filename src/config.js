require('dotenv').config();
const path = require('path');

const config = {
  // Telegram
  BOT_TOKEN: process.env.BOT_TOKEN,
  ADMIN_ID: Number(process.env.ADMIN_ID),
  DISPUTE_GROUP_ID: -5587891443,

  // File paths
  DATA_DIR: path.join(__dirname, '..', 'data'),
  DEALS_FILE: path.join(__dirname, '..', 'data', 'deals.json'),
  USERS_FILE: path.join(__dirname, '..', 'data', 'users.json'),
  REVIEWS_FILE: path.join(__dirname, '..', 'data', 'reviews.json'),

  // Business settings
  PLATFORM_FEE_PERCENT: 5,          // 5% fee on successful deals
  DISPUTE_FEE_PERCENT: 2,           // fee when dispute is resolved
  SUPPORTED_CURRENCIES: ['USDT', 'BTC', 'ETH', 'SOL', 'LTC'],
  DEFAULT_NETWORKS: {
    USDT: ['TRC20', 'ERC20', 'BEP20', 'Solana'],
    BTC: ['Bitcoin'],
    ETH: ['ERC20'],
    SOL: ['Solana'],
    LTC: ['Litecoin']
  }
};

// Basic validation
if (!config.BOT_TOKEN) {
  console.error('❌ BOT_TOKEN is missing in .env');
  process.exit(1);
}
if (!config.ADMIN_ID || isNaN(config.ADMIN_ID)) {
  console.error('❌ ADMIN_ID is missing or invalid in .env');
  process.exit(1);
}

module.exports = config;