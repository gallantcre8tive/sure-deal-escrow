require('dotenv').config();
const bot = require('./bot');
const { restoreAllTimers } = require('./services/timer');

// ======================
// Register all handlers
// ======================
require('./handlers/start')(bot);
require('./handlers/deals')(bot);
require('./handlers/payment')(bot);
require('./handlers/delivery')(bot);
require('./handlers/dispute')(bot);
require('./handlers/admin')(bot);
require('./handlers/reviews')(bot);

// ======================
// Launch the bot
// ======================
bot.launch()
  .then(() => {
    console.log('✅ Sure Deal Escrow bot is running...');
    restoreAllTimers(bot); // Restore deadline timers for active deals
  })
  .catch((err) => {
    console.error('❌ Failed to launch bot:', err);
    process.exit(1);
  });

// Graceful stop
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));