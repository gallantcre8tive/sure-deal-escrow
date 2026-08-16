const { Markup } = require('telegraf');
const users = require('../data/users');
const deals = require('../data/deals');
const { ACTIONS, STATUS } = require('../utils/constants');
const config = require('../config');

module.exports = (bot) => {

  // ======================
  // /start command + deep link handling
  // ======================
  bot.start(async (ctx) => {
    users.getOrCreate(ctx);

    const payload = ctx.startPayload; // e.g. "accept_a1b2c3d4"

    // ----- Deep link: Accept a deal -----
    if (payload && payload.startsWith('accept_')) {
      const dealId = payload.replace('accept_', '');
      const deal = deals.findById(dealId);

      if (!deal) {
        return ctx.reply('❌ This deal does not exist or has already been closed.');
      }

      if (deal.status !== STATUS.PENDING_ACCEPTANCE) {
        return ctx.reply(`This deal is no longer waiting for acceptance.\nCurrent status: ${deal.status}`);
      }

      // Prevent the creator from accepting their own deal
      if (deal.creatorId === ctx.from.id || deal.buyer === ctx.from.id) {
        return ctx.reply('You cannot accept your own deal.');
      }

      // Assign the current user as the seller
      deals.update(dealId, {
        seller: ctx.from.id
      });

      await ctx.reply(
        `📩 <b>You have been invited to a deal</b>\n\n` +
        `🆔 Deal ID: <code>${deal.dealId}</code>\n` +
        `💰 Amount: <b>${deal.amount} ${deal.currency}</b>` +
        (deal.network ? ` (${deal.network})` : '') + `\n` +
        `📝 Description: ${deal.description}\n` +
        `⏳ Timeframe: ${deal.days} day(s)\n\n` +
        `Do you want to accept this deal?`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback('✅ Accept Deal', `ACCEPT_DEAL_${dealId}`),
              Markup.button.callback('❌ Decline', `DECLINE_DEAL_${dealId}`)
            ]
          ])
        }
      );
      return;
    }

    // ----- Normal /start -----
    const name = ctx.from.first_name || 'there';

    await ctx.reply(
      `🛡️ <b>Welcome to Sure Deal Escrow</b>, ${name}!\n\n` +
      `Your trusted multi-currency crypto escrow service on Telegram.\n\n` +
      `Supported: USDT • BTC • ETH • SOL • LTC\n\n` +
      `Use the buttons below or these commands:\n` +
      `/newdeal – Create a new escrow deal\n` +
      `/mydeals – View your deals\n` +
      `/stats – Platform statistics\n` +
      `/help – How to use this bot`,
      {
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
          [Markup.button.callback('🤝 Create New Deal', ACTIONS.CREATE_DEAL)],
          [Markup.button.callback('📋 My Deals', ACTIONS.MY_DEALS)],
          [Markup.button.callback('📊 Platform Stats', ACTIONS.SHOW_STATS)]
        ])
      }
    );
  });

  // ======================
  // /help command
  // ======================
  bot.command('help', async (ctx) => {
    await ctx.reply(
      `🛡️ <b>Sure Deal Escrow – How to Use</b>\n\n` +

      `🔹 <b>Create a Deal</b>\n` +
      `/newdeal → Follow the steps and send the link to the seller\n\n` +

      `🔹 <b>Seller Accepts</b>\n` +
      `Seller clicks the link → Accept or Decline\n\n` +

      `🔹 <b>Payment</b>\n` +
      `Buyer sends the exact amount → Uploads screenshot → Admin confirms\n\n` +

      `🔹 <b>Delivery</b>\n` +
      `Seller clicks “Deliver Work” → Sends files → Types /done\n` +
      `Buyer reviews → Accept & Release or Open Dispute\n\n` +

      `🔹 <b>Dispute</b>\n` +
      `Click “Open Dispute” → Join the group → Admin decides\n\n` +

      `🔹 <b>Commands</b>\n` +
      `/start – Main menu\n` +
      `/newdeal – Create new deal\n` +
      `/mydeals – View your deals\n` +
      `/stats – Platform ratings\n` +
      `/help – Show this guide\n\n` +

      `Platform fee: <b>5%</b> (deducted from seller)`,
      { parse_mode: 'HTML' }
    );
  });

  // ======================
  // Menu buttons
  // ======================
  bot.action(ACTIONS.CREATE_DEAL, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}
    ctx.session = ctx.session || {};
    ctx.session.creating = { step: 'counterparty' };
    await ctx.reply('Please enter the counterparty’s Telegram username (without @):');
  });

  bot.action(ACTIONS.MY_DEALS, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}
    await ctx.reply('Use the command /mydeals to see your deals.');
  });
};