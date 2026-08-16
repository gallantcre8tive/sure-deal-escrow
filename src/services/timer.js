const deals = require('../data/deals');
const { STATUS } = require('../utils/constants');
const { notifyUser, notifyAdmin } = require('./notify');

// Store active timers so we can clear them if needed
const activeTimers = new Map();

/**
 * Start countdown reminders for a deal
 * Sends reminders at 24h and 12h remaining
 */
function startDealTimer(bot, deal) {
  if (!deal.deadline || deal.status !== STATUS.IN_PROGRESS) return;

  const now = Date.now();
  const timeLeft = deal.deadline - now;

  if (timeLeft <= 0) {
    // Already expired
    handleExpiredDeal(bot, deal);
    return;
  }

  // Clear any existing timers for this deal
  clearDealTimers(deal.dealId);

  const timers = [];

  // 24 hours remaining reminder
  const twentyFourHours = 24 * 60 * 60 * 1000;
  if (timeLeft > twentyFourHours) {
    const t24 = setTimeout(() => {
      sendReminder(bot, deal, '24 hours');
    }, timeLeft - twentyFourHours);
    timers.push(t24);
  }

  // 12 hours remaining reminder
  const twelveHours = 12 * 60 * 60 * 1000;
  if (timeLeft > twelveHours) {
    const t12 = setTimeout(() => {
      sendReminder(bot, deal, '12 hours');
    }, timeLeft - twelveHours);
    timers.push(t12);
  }

  // Deadline reached
  const tDeadline = setTimeout(() => {
    handleExpiredDeal(bot, deal);
  }, timeLeft);
  timers.push(tDeadline);

  activeTimers.set(deal.dealId, timers);
}

/**
 * Send a reminder to the seller
 */
async function sendReminder(bot, deal, remaining) {
  const message =
    `⏳ *Reminder*\n\n` +
    `Deal \`${deal.dealId}\` has *${remaining}* remaining.\n` +
    `Please deliver the work before the deadline.`;

  await notifyUser(bot, deal.seller, message);
}

/**
 * Handle deal that reached its deadline
 */
async function handleExpiredDeal(bot, deal) {
  // Reload latest status
  const current = deals.findById(deal.dealId);
  if (!current || current.status !== STATUS.IN_PROGRESS) return;

  const message =
    `⏰ *Deadline Reached*\n\n` +
    `Deal \`${deal.dealId}\` has reached its delivery deadline.\n` +
    `Please take action (deliver work or open dispute).`;

  await notifyUser(bot, deal.seller, message);
  await notifyUser(bot, deal.buyer, message);
  await notifyAdmin(bot, `⏰ Deal \`${deal.dealId}\` deadline reached.`);
}

/**
 * Clear all timers for a deal (e.g. when disputed or completed)
 */
function clearDealTimers(dealId) {
  const timers = activeTimers.get(dealId);
  if (timers) {
    timers.forEach(clearTimeout);
    activeTimers.delete(dealId);
  }
}

/**
 * Restart timers for all active deals (call this on bot startup)
 */
function restoreAllTimers(bot) {
  const allDeals = deals.getAll();
  allDeals.forEach(deal => {
    if (deal.status === STATUS.IN_PROGRESS && deal.deadline) {
      startDealTimer(bot, deal);
    }
  });
  console.log(`Restored timers for ${activeTimers.size} active deals`);
}

module.exports = {
  startDealTimer,
  clearDealTimers,
  restoreAllTimers
};