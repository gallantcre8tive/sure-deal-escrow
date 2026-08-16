const { Markup } = require('telegraf');
const deals = require('../data/deals');
const config = require('../config');
const { STATUS, ACTIONS } = require('../utils/constants');
const walletService = require('../services/wallet');
const { startDealTimer } = require('../services/timer');

module.exports = (bot) => {

  // ======================
  // Helper: Send deposit address
  // ======================
  async function sendDepositAddress(ctx, deal) {
    try {
      const addressInfo = walletService.getDepositAddress(deal.currency, deal.network);

      await ctx.reply(
        `💳 <b>Payment Required</b>\n\n` +
        `Deal ID: <code>${deal.dealId}</code>\n` +
        `Amount: <b>${deal.amount} ${deal.currency}</b>` +
        (deal.network ? ` (${deal.network})` : '') + `\n\n` +
        `Please send the exact amount to the following address:\n\n` +
        `<code>${addressInfo.address}</code>\n\n` +
        `Network: <b>${addressInfo.network}</b>\n\n` +
        `⚠️ Send only ${deal.currency} on the correct network.\n` +
        `After sending, click the button below and upload your payment screenshot.`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ I Have Paid – Upload Proof', `${ACTIONS.MARK_PAID}${deal.dealId}`)]
          ])
        }
      );
    } catch (err) {
      console.error('sendDepositAddress error:', err.message);
      await ctx.reply('⚠️ Could not generate deposit address. Please contact admin.');
    }
  }

  module.exports.sendDepositAddress = sendDepositAddress;

  // ======================
  // Buyer clicks "I Have Paid"
  // ======================
  bot.action(new RegExp(`^${ACTIONS.MARK_PAID}(.+)`), async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.buyer !== ctx.from.id) {
      return ctx.reply('Only the buyer can mark this deal as paid.');
    }
    if (deal.status !== STATUS.AWAITING_PAYMENT && deal.status !== STATUS.PENDING_ACCEPTANCE) {
      return ctx.reply(`This deal is currently in status: ${deal.status}`);
    }

    ctx.session = ctx.session || {};
    ctx.session.awaitingProof = dealId;

    deals.update(dealId, { status: STATUS.WAITING_PAYMENT });

    await ctx.reply(
      '📸 Please upload the payment screenshot now.\n\n' +
      'Send it as a <b>photo</b> (not as a file).',
      { parse_mode: 'HTML' }
    );
  });

  // ======================
  // Receive payment screenshot
  // ======================
  bot.on('photo', async (ctx, next) => {
    if (!ctx.session?.awaitingProof) return next();

    const dealId = ctx.session.awaitingProof;
    const deal = deals.findById(dealId);

    if (!deal || deal.buyer !== ctx.from.id) {
      delete ctx.session.awaitingProof;
      return next();
    }

    const photo = ctx.message.photo;
    const fileId = photo[photo.length - 1].file_id;

    deals.update(dealId, {
      paymentProof: fileId,
      status: STATUS.WAITING_PAYMENT
    });

    delete ctx.session.awaitingProof;

    await ctx.reply('✅ Screenshot received! An admin will verify the payment shortly.');

    try {
      await bot.telegram.sendPhoto(config.ADMIN_ID, fileId, {
        caption:
          `💳 <b>Payment Proof Received</b>\n\n` +
          `Deal ID: <code>${dealId}</code>\n` +
          `Amount: ${deal.amount} ${deal.currency}` +
          (deal.network ? ` (${deal.network})` : '') + `\n` +
          `Buyer: ${deal.buyer}`,
        parse_mode: 'HTML',
        ...Markup.inlineKeyboard([
          [
            Markup.button.callback('✅ Confirm Payment', `${ACTIONS.CONFIRM_PAY}${dealId}`),
            Markup.button.callback('❌ Reject', `${ACTIONS.REJECT_PAY}${dealId}`)
          ]
        ])
      });
    } catch (err) {
      console.error('Failed to send proof to admin:', err.message);
    }
  });

  // ======================
  // Admin confirms payment
  // ======================
  bot.action(new RegExp(`^${ACTIONS.CONFIRM_PAY}(.+)`), async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) {
      return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    }

    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');

    const deadline = Date.now() + (deal.days * 24 * 60 * 60 * 1000);

    deals.update(dealId, {
      status: STATUS.IN_PROGRESS,
      startedAt: Date.now(),
      deadline
    });

    // ===== Start automated deadline reminders =====
    startDealTimer(bot, deals.findById(dealId));

    // Update admin message
    try {
      const oldCaption = ctx.callbackQuery.message.caption || '';
      await ctx.editMessageCaption(
        oldCaption + `\n\n✅ <b>Payment confirmed by admin</b>\nStatus → in_progress`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}

    // Notify buyer
    try {
      if (deal.buyer) {
        await bot.telegram.sendMessage(
          deal.buyer,
          `✅ <b>Payment Confirmed!</b>\n\n` +
          `Deal <code>${dealId}</code> is now <b>In Progress</b>.\n` +
          `The seller has <b>${deal.days} day(s)</b> to deliver the work.`,
          { parse_mode: 'HTML' }
        );
      }
    } catch (e) {}

    // Send controls to the SELLER
    try {
      if (deal.seller) {
        await bot.telegram.sendMessage(
          deal.seller,
          `🚀 <b>Work has started!</b>\n\n` +
          `Deal ID: <code>${dealId}</code>\n` +
          `Amount: <b>${deal.amount} ${deal.currency}</b>\n` +
          `You have <b>${deal.days} day(s)</b> to deliver.\n\n` +
          `Use the buttons below:`,
          {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
              [Markup.button.callback('📦 Deliver Work', `DELIVER_WORK_${dealId}`)],
              [Markup.button.callback('⏳ Request Extension', `REQUEST_EXTENSION_${dealId}`)],
              [Markup.button.callback('⚠️ Open Dispute', `OPEN_DISPUTE_${dealId}`)]
            ])
          }
        );
      }
    } catch (e) {
      console.error('Failed to send seller controls:', e.message);
    }
  });

  // ======================
  // Admin rejects payment
  // ======================
  bot.action(new RegExp(`^${ACTIONS.REJECT_PAY}(.+)`), async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) {
      return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    }

    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, {
      status: STATUS.AWAITING_PAYMENT,
      paymentProof: null
    });

    try {
      const oldCaption = ctx.callbackQuery.message.caption || '';
      await ctx.editMessageCaption(
        oldCaption + `\n\n❌ <b>Payment rejected by admin</b>`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}

    try {
      await bot.telegram.sendMessage(
        deal.buyer,
        `❌ Your payment proof for deal <code>${dealId}</code> was rejected.\n` +
        `Please check the transaction and try again.`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {
      console.error(e.message);
    }
  });
};