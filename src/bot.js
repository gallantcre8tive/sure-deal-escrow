const { Telegraf, session } = require('telegraf');
const config = require('./config');

// Create the bot instance
const bot = new Telegraf(config.BOT_TOKEN);

// Enable session middleware (needed for deal creation wizard)
bot.use(session());

// Global error handler
bot.catch((err, ctx) => {
  console.error(`Error for ${ctx.updateType}:`, err);
  ctx.reply('⚠️ Something went wrong. Please try again later.').catch(() => {});
});

module.exports = bot;