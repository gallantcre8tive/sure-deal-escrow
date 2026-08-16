const { Markup } = require('telegraf');
const deals = require('../data/deals');
const config = require('../config');
const { STATUS, ACTIONS } = require('../utils/constants');
const disputeGroup = require('../services/disputeGroup');
const { getFeeBreakdown } = require('../utils/helpers');

module.exports = (bot) => {

  // ======================
  // Open Dispute
  // ======================
  bot.action(new RegExp(`^${ACTIONS.OPEN_DISPUTE}(.+)`), async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');

    const isParty = deal.buyer === ctx.from.id || deal.seller === ctx.from.id;
    if (!isParty) return ctx.reply('Only the buyer or seller can open a dispute.');

    if (deal.status === STATUS.DISPUTE) {
      return ctx.reply('This deal is already in dispute.');
    }

    deals.update(dealId, {
      status: STATUS.DISPUTE,
      disputedBy: ctx.from.id,
      buyerAgreed: false,
      sellerAgreed: false
    });

    await ctx.reply('⚠️ Dispute opened. Creating group invite...');

    await disputeGroup.createDisputeInvite(bot, deal);

    const initiatedBy = ctx.from.id === deal.buyer ? 'Buyer' : 'Seller';

    try {
      await bot.telegram.sendMessage(
        config.ADMIN_ID,
        `⚠️ <b>DISPUTE TRIGGERED</b>\n\n` +
        `Deal ID: <code>${dealId}</code>\n` +
        `Amount: <b>${deal.amount} ${deal.currency}</b>\n` +
        `Initiated by: <b>${initiatedBy}</b>\n\n` +
        `Choose a resolution:`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [
              Markup.button.callback('💸 Refund Buyer', `RESOLVE_REFUND_${dealId}`),
              Markup.button.callback('🎉 Release Seller', `RESOLVE_RELEASE_${dealId}`)
            ],
            [
              Markup.button.callback('✅ Mark as Resolved (Continue)', `RESOLVE_CONTINUE_${dealId}`)
            ],
            [
              Markup.button.callback('⚖️ Split Payment', `RESOLVE_SPLIT_${dealId}`)
            ]
          ])
        }
      );
    } catch (err) {
      console.error('Admin notify error:', err.message);
    }
  });

  // ======================
  // 1. Refund Buyer
  // ======================
  bot.action(/RESOLVE_REFUND_(.+)/, async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, { status: STATUS.REFUNDED });

    try {
      await ctx.editMessageText(`✅ Deal <code>${dealId}</code> → <b>REFUNDED</b> to Buyer`, { parse_mode: 'HTML' });
    } catch (e) {}

    try {
      await bot.telegram.sendMessage(
        deal.buyer,
        `🔴 <b>Refund Granted</b>\n\nDeal <code>${dealId}</code>\n\n` +
        `Submit your refund wallet:\n<code>REFUND_WALLET ${dealId} wallet_address network</code>`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });

  // ======================
  // 2. Release to Seller (with fee)
  // ======================
  bot.action(/RESOLVE_RELEASE_(.+)/, async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, { status: STATUS.COMPLETED });

    const fee = getFeeBreakdown(deal.amount);

    try {
      await ctx.editMessageText(
        `✅ Deal <code>${dealId}</code> → <b>RELEASED</b> to Seller\n` +
        `Seller will receive: <b>${fee.sellerReceives} ${deal.currency}</b> (after 5% fee)`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}

    try {
      await bot.telegram.sendMessage(
        deal.seller,
        `🎉 <b>Funds Released to You</b>\n\n` +
        `Deal: <code>${dealId}</code>\n` +
        `Original Amount: ${deal.amount} ${deal.currency}\n` +
        `Platform Fee (5%): -${fee.feeAmount} ${deal.currency}\n` +
        `You will receive: <b>${fee.sellerReceives} ${deal.currency}</b>\n\n` +
        `Submit your payout details:\n` +
        `<code>PAYOUT ${dealId} wallet_address network</code>`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });

  // ======================
  // 3. Mark as Resolved → Continue Deal
  // ======================
  bot.action(/RESOLVE_CONTINUE_(.+)/, async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, {
      buyerAgreed: false,
      sellerAgreed: false
    });

    try {
      await ctx.editMessageText(
        `✅ Admin marked deal <code>${dealId}</code> as <b>Resolved – Waiting for both parties to agree</b>`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}

    const agreeKeyboard = Markup.inlineKeyboard([
      [Markup.button.callback('✅ I Agree to Continue', `AGREE_CONTINUE_${dealId}`)]
    ]);

    const msg =
      `🤝 <b>Admin has mediated this dispute</b>\n\n` +
      `Deal: <code>${dealId}</code>\n\n` +
      `The admin suggests continuing the deal under the original terms.\n\n` +
      `Do you agree to continue?`;

    try {
      await bot.telegram.sendMessage(deal.buyer, msg, { parse_mode: 'HTML', ...agreeKeyboard });
      await bot.telegram.sendMessage(deal.seller, msg, { parse_mode: 'HTML', ...agreeKeyboard });
    } catch (e) {}
  });

  // Both parties click "I Agree to Continue"
  bot.action(/AGREE_CONTINUE_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    const isBuyer = ctx.from.id === deal.buyer;
    const isSeller = ctx.from.id === deal.seller;

    if (!isBuyer && !isSeller) return ctx.reply('You are not part of this deal.');

    if (isBuyer) deals.update(dealId, { buyerAgreed: true });
    if (isSeller) deals.update(dealId, { sellerAgreed: true });

    const updated = deals.findById(dealId);

    await ctx.editMessageText('✅ You have agreed to continue the deal.', { parse_mode: 'HTML' });

    if (updated.buyerAgreed && updated.sellerAgreed) {
      deals.update(dealId, {
        status: STATUS.IN_PROGRESS,
        buyerAgreed: false,
        sellerAgreed: false
      });

      const successMsg = `✅ <b>Both parties agreed!</b>\n\nDeal <code>${dealId}</code> is now back to <b>In Progress</b>.`;

      try {
        await bot.telegram.sendMessage(deal.buyer, successMsg, { parse_mode: 'HTML' });
        await bot.telegram.sendMessage(deal.seller, successMsg, { parse_mode: 'HTML' });
      } catch (e) {}

      try {
        await bot.telegram.sendMessage(
          deal.seller,
          `🚀 <b>You can continue working</b>\n\nDeal: <code>${dealId}</code>`,
          {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
              [Markup.button.callback('📦 Deliver Work', `DELIVER_WORK_${dealId}`)],
              [Markup.button.callback('⏳ Request Extension', `REQUEST_EXTENSION_${dealId}`)],
              [Markup.button.callback('⚠️ Open Dispute', `OPEN_DISPUTE_${dealId}`)]
            ])
          }
        );
      } catch (e) {}
    }
  });

  // ======================
  // 4. Split Payment
  // ======================
  bot.action(/RESOLVE_SPLIT_(.+)/, async (ctx) => {
    if (ctx.from.id !== config.ADMIN_ID) return ctx.answerCbQuery('Unauthorized', { show_alert: true });
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    ctx.session = ctx.session || {};
    ctx.session.splitDeal = dealId;

    await ctx.reply(
      `⚖️ <b>Split Payment</b>\n\n` +
      `Deal: <code>${dealId}</code>\n` +
      `Total Amount: <b>${deal.amount} ${deal.currency}</b>\n\n` +
      `What percentage should go to the <b>Seller</b>?\n` +
      `Example: Type <code>60</code> for 60% to Seller and 40% to Buyer.`,
      { parse_mode: 'HTML' }
    );
  });

  // Admin types the percentage
  bot.on('text', async (ctx, next) => {
    if (!ctx.session?.splitDeal) return next();
    if (ctx.from.id !== config.ADMIN_ID) return next();

    const dealId = ctx.session.splitDeal;
    const deal = deals.findById(dealId);
    if (!deal) {
      delete ctx.session.splitDeal;
      return ctx.reply('Deal not found.');
    }

    const percent = parseInt(ctx.message.text.trim(), 10);
    if (isNaN(percent) || percent < 0 || percent > 100) {
      return ctx.reply('Please enter a valid number between 0 and 100.');
    }

    const sellerAmount = +(deal.amount * (percent / 100)).toFixed(6);
    const buyerAmount = +(deal.amount - sellerAmount).toFixed(6);

    delete ctx.session.splitDeal;

    deals.update(dealId, {
      status: 'split',
      splitSellerPercent: percent,
      splitSellerAmount: sellerAmount,
      splitBuyerAmount: buyerAmount
    });

    await ctx.reply(
      `✅ Split decided:\n\n` +
      `Seller receives: <b>${sellerAmount} ${deal.currency}</b> (${percent}%)\n` +
      `Buyer receives: <b>${buyerAmount} ${deal.currency}</b> (${100 - percent}%)\n\n` +
      `Both parties will now be asked for their wallet addresses.`,
      { parse_mode: 'HTML' }
    );

    try {
      await bot.telegram.sendMessage(
        deal.seller,
        `⚖️ <b>Split Payment Decided</b>\n\n` +
        `You will receive: <b>${sellerAmount} ${deal.currency}</b>\n\n` +
        `Submit your wallet:\n<code>PAYOUT ${dealId} wallet_address network</code>`,
        { parse_mode: 'HTML' }
      );

      await bot.telegram.sendMessage(
        deal.buyer,
        `⚖️ <b>Split Payment Decided</b>\n\n` +
        `You will receive: <b>${buyerAmount} ${deal.currency}</b>\n\n` +
        `Submit your refund wallet:\n<code>REFUND_WALLET ${dealId} wallet_address network</code>`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });

  // ======================
  // Refund wallet
  // ======================
  bot.hears(/^REFUND_WALLET\s+(\S+)\s+(\S+)\s+(.+)$/i, async (ctx) => {
    const [, dealId, address, network] = ctx.match;
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.buyer !== ctx.from.id) return ctx.reply('Only the buyer can submit this.');
    if (deal.status !== STATUS.REFUNDED && deal.status !== 'split') {
      return ctx.reply('This deal is not in refund/split status.');
    }

    deals.update(dealId, {
      payoutAddress: address,
      payoutNetwork: network
    });

    await ctx.reply('✅ Details submitted. Admin will process the payment.');

    try {
      await bot.telegram.sendMessage(
        config.ADMIN_ID,
        `💸 <b>Buyer Wallet Received</b>\n\n` +
        `Deal: <code>${dealId}</code>\n` +
        `Amount: ${deal.splitBuyerAmount || deal.amount} ${deal.currency}\n` +
        `Wallet: <code>${address}</code>\nNetwork: ${network}`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });
};