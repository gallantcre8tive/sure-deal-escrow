const config = require('../config');

/**
 * Send a message to the admin (using HTML – much more reliable)
 */
async function notifyAdmin(bot, text, extra = {}) {
  try {
    await bot.telegram.sendMessage(config.ADMIN_ID, text, {
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...extra
    });
  } catch (err) {
    console.error('Failed to notify admin:', err.message);
  }
}

/**
 * Send a message to a specific user
 */
async function notifyUser(bot, userId, text, extra = {}) {
  if (!userId) return;
  try {
    await bot.telegram.sendMessage(userId, text, {
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...extra
    });
  } catch (err) {
    console.error(`Failed to notify user ${userId}:`, err.message);
  }
}

/**
 * Notify both buyer and seller of a deal
 */
async function notifyParties(bot, deal, text, extra = {}) {
  await Promise.all([
    notifyUser(bot, deal.buyer, text, extra),
    notifyUser(bot, deal.seller, text, extra)
  ]);
}

module.exports = {
  notifyAdmin,
  notifyUser,
  notifyParties
};