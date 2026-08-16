const { Markup } = require('telegraf');
const deals = require('../data/deals');
const config = require('../config');
const { STATUS, ACTIONS } = require('../utils/constants');
const { getFeeBreakdown } = require('../utils/helpers');

module.exports = (bot) => {

  // ======================
  // Seller starts delivery
  // ======================
  bot.action(new RegExp(`^${ACTIONS.DELIVER_WORK}(.+)`), async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.seller !== ctx.from.id) {
      return ctx.reply('Only the seller can deliver work for this deal.');
    }
    if (deal.status !== STATUS.IN_PROGRESS) {
      return ctx.reply(`Deal is currently in status: ${deal.status}`);
    }

    ctx.session = ctx.session || {};
    ctx.session.awaitingDelivery = dealId;

    await ctx.reply(
      '📦 <b>Delivery Mode Activated</b>\n\n' +
      'Send all the files, photos, or text now.\n' +
      'When you have finished sending everything, type:\n' +
      '<code>/done</code>',
      { parse_mode: 'HTML' }
    );
  });

  // ======================
  // Receive delivery files
  // ======================
  bot.on(['document', 'photo', 'text'], async (ctx, next) => {
    if (!ctx.session?.awaitingDelivery) return next();
    if (ctx.message.text && ctx.message.text.startsWith('/')) return next();

    const dealId = ctx.session.awaitingDelivery;
    const deal = deals.findById(dealId);

    if (!deal || deal.seller !== ctx.from.id) {
      delete ctx.session.awaitingDelivery;
      return next();
    }

    let entry = null;

    if (ctx.message.document) {
      entry = {
        type: 'document',
        fileId: ctx.message.document.file_id,
        name: ctx.message.document.file_name || 'file'
      };
    } else if (ctx.message.photo) {
      entry = {
        type: 'photo',
        fileId: ctx.message.photo[ctx.message.photo.length - 1].file_id
      };
    } else if (ctx.message.text) {
      entry = {
        type: 'text',
        content: ctx.message.text
      };
    }

    if (entry) {
      const currentFiles = deal.deliveryFiles || [];
      currentFiles.push(entry);
      deals.update(dealId, { deliveryFiles: currentFiles });
      await ctx.reply('✅ Added. Send more or type /done when finished.');
    }
  });

  // ======================
  // Seller finishes delivery → forward files to buyer
  // ======================
  bot.command('done', async (ctx) => {
    if (!ctx.session?.awaitingDelivery) {
      return ctx.reply('You are not currently delivering any work.');
    }

    const dealId = ctx.session.awaitingDelivery;
    const deal = deals.findById(dealId);

    if (!deal || deal.seller !== ctx.from.id) {
      delete ctx.session.awaitingDelivery;
      return ctx.reply('Invalid delivery session.');
    }

    const files = deal.deliveryFiles || [];

    if (files.length === 0) {
      return ctx.reply('You have not sent any files yet. Please send the work first.');
    }

    deals.update(dealId, { status: STATUS.DELIVERED });
    delete ctx.session.awaitingDelivery;

    await ctx.reply('✅ Work submitted successfully. The buyer will now review it.');

    // Forward all files to the BUYER
    try {
      await bot.telegram.sendMessage(
        deal.buyer,
        `📦 <b>Work has been delivered!</b>\n\n` +
        `Deal: <code>${dealId}</code>\n` +
        `Seller has submitted the following files:`,
        { parse_mode: 'HTML' }
      );

      for (const file of files) {
        if (file.type === 'photo') {
          await bot.telegram.sendPhoto(deal.buyer, file.fileId);
        } else if (file.type === 'document') {
          await bot.telegram.sendDocument(deal.buyer, file.fileId, {
            caption: file.name || ''
          });
        } else if (file.type === 'text') {
          await bot.telegram.sendMessage(deal.buyer, file.content);
        }
      }

      // Action buttons
      await bot.telegram.sendMessage(
        deal.buyer,
        `Please review the work above and choose an action:`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ Accept & Release Funds', `${ACTIONS.ACCEPT_DELIVERY}${dealId}`)],
            [Markup.button.callback('⚠️ Open Dispute', `${ACTIONS.OPEN_DISPUTE}${dealId}`)]
          ])
        }
      );
    } catch (err) {
      console.error('Failed to deliver files to buyer:', err.message);
      await ctx.reply('⚠️ There was a problem sending the files to the buyer. Please contact admin.');
    }
  });

  // ======================
  // Buyer accepts delivery
  // ======================
  bot.action(new RegExp(`^${ACTIONS.ACCEPT_DELIVERY}(.+)`), async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.buyer !== ctx.from.id) {
      return ctx.reply('Only the buyer can accept the delivery.');
    }
    if (deal.status !== STATUS.DELIVERED) {
      return ctx.reply(`Deal is currently in status: ${deal.status}`);
    }

    deals.update(dealId, { status: STATUS.COMPLETED });

    const fee = getFeeBreakdown(deal.amount);

    await ctx.editMessageText(
      `✅ <b>Delivery Accepted</b>\n\nDeal <code>${dealId}</code> is now completed.`,
      { parse_mode: 'HTML' }
    );

    // Ask seller for payout (with fee info)
    try {
      await bot.telegram.sendMessage(
        deal.seller,
        `🎉 <b>Funds Released!</b>\n\n` +
        `Deal: <code>${dealId}</code>\n` +
        `Original Amount: ${deal.amount} ${deal.currency}\n` +
        `Platform Fee (5%): -${fee.feeAmount} ${deal.currency}\n` +
        `You will receive: <b>${fee.sellerReceives} ${deal.currency}</b>\n\n` +
        `Please send your payout details:\n` +
        `<code>PAYOUT ${dealId} wallet_address network</code>`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      console.error('Failed to ask seller for payout:', err.message);
    }

    // Notify admin
    try {
      await bot.telegram.sendMessage(
        config.ADMIN_ID,
        `✅ Deal <code>${dealId}</code> completed.\n` +
        `Seller will receive: <b>${fee.sellerReceives} ${deal.currency}</b> (after 5% fee)`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}

    // Ask for reviews
    const reviewKeyboard = Markup.inlineKeyboard([
      [
        Markup.button.callback('⭐1', `REVIEW_${dealId}_1`),
        Markup.button.callback('⭐2', `REVIEW_${dealId}_2`),
        Markup.button.callback('⭐3', `REVIEW_${dealId}_3`),
        Markup.button.callback('⭐4', `REVIEW_${dealId}_4`),
        Markup.button.callback('⭐5', `REVIEW_${dealId}_5`)
      ]
    ]);

    const reviewMsg = `🌟 <b>Please rate this deal</b> (<code>${dealId}</code>)`;

    try {
      await bot.telegram.sendMessage(deal.buyer, reviewMsg, { parse_mode: 'HTML', ...reviewKeyboard });
      await bot.telegram.sendMessage(deal.seller, reviewMsg, { parse_mode: 'HTML', ...reviewKeyboard });
    } catch (e) {}
  });

  // ======================
  // Seller submits payout
  // ======================
  bot.hears(/^PAYOUT\s+(\S+)\s+(\S+)\s+(.+)$/i, async (ctx) => {
    const [, dealId, address, network] = ctx.match;
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.seller !== ctx.from.id) return ctx.reply('Only the seller can submit payout details.');
    if (deal.status !== STATUS.COMPLETED) {
      return ctx.reply('This deal is not completed yet.');
    }

    const fee = getFeeBreakdown(deal.amount);

    deals.update(dealId, {
      payoutAddress: address,
      payoutNetwork: network
    });

    await ctx.reply('✅ Payout details received. Admin will process it shortly.');

    try {
      await bot.telegram.sendMessage(
        config.ADMIN_ID,
        `💸 <b>Payout Required</b>\n\n` +
        `Deal: <code>${dealId}</code>\n` +
        `Original Amount: ${deal.amount} ${deal.currency}\n` +
        `Platform Fee (5%): -${fee.feeAmount} ${deal.currency}\n` +
        `Seller Receives: <b>${fee.sellerReceives} ${deal.currency}</b>\n` +
        `Wallet: <code>${address}</code>\n` +
        `Network: ${network}`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {}
  });

  // ======================
  // REQUEST EXTENSION – Step 1
  // ======================
  bot.action(new RegExp(`^${ACTIONS.REQUEST_EXTENSION}(.+)`), async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.seller !== ctx.from.id) {
      return ctx.reply('Only the seller can request an extension.');
    }
    if (deal.status !== STATUS.IN_PROGRESS) {
      return ctx.reply('You can only request extension while the deal is in progress.');
    }

    ctx.session = ctx.session || {};
    ctx.session.extension = { dealId, step: 'days' };

    await ctx.reply(
      '⏳ <b>Request Extension</b>\n\n' +
      'How many extra days do you need? (Enter a number)',
      { parse_mode: 'HTML' }
    );
  });

  // ======================
  // Extension wizard (days + reason)
  // ======================
  bot.on('text', async (ctx, next) => {
    if (!ctx.session?.extension) return next();

    const { dealId, step } = ctx.session.extension;
    const text = ctx.message.text.trim();

    if (step === 'days') {
      const days = parseInt(text, 10);
      if (isNaN(days) || days < 1 || days > 30) {
        return ctx.reply('Please enter a valid number of days (1–30):');
      }

      ctx.session.extension.days = days;
      ctx.session.extension.step = 'reason';
      return ctx.reply('Please write the reason for the extension:');
    }

    if (step === 'reason') {
      if (text.length < 5) {
        return ctx.reply('Reason is too short. Please explain properly:');
      }

      const extraDays = ctx.session.extension.days;
      const reason = text;
      const deal = deals.findById(dealId);

      delete ctx.session.extension;

      await ctx.reply('✅ Extension request sent to the buyer.');

      try {
        await bot.telegram.sendMessage(
          deal.buyer,
          `⏳ <b>Extension Request</b>\n\n` +
          `Deal: <code>${dealId}</code>\n` +
          `Seller is requesting <b>+${extraDays} extra day(s)</b>.\n\n` +
          `<b>Reason:</b>\n${reason}\n\n` +
          `What would you like to do?`,
          {
            parse_mode: 'HTML',
            ...Markup.inlineKeyboard([
              [Markup.button.callback(`✅ Accept +${extraDays} days`, `EXT_ACCEPT_${dealId}_${extraDays}`)],
              [Markup.button.callback('❌ Decline Extension', `EXT_DECLINE_${dealId}`)],
              [Markup.button.callback('⚠️ Open Dispute', `OPEN_DISPUTE_${dealId}`)]
            ])
          }
        );
      } catch (err) {
        console.error('Failed to send extension request:', err.message);
      }
    }
  });

  // ======================
  // Buyer accepts extension
  // ======================
  bot.action(/EXT_ACCEPT_(.+)_(\d+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const extraDays = parseInt(ctx.match[2], 10);
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.buyer !== ctx.from.id) {
      return ctx.reply('Only the buyer can accept an extension.');
    }

    const newDeadline = (deal.deadline || Date.now()) + (extraDays * 24 * 60 * 60 * 1000);

    deals.update(dealId, {
      deadline: newDeadline,
      days: deal.days + extraDays
    });

    await ctx.editMessageText(
      `✅ Extension accepted. New deadline has been updated (+${extraDays} days).`,
      { parse_mode: 'HTML' }
    );

    try {
      await bot.telegram.sendMessage(
        deal.seller,
        `✅ <b>Extension Accepted!</b>\n\n` +
        `Deal <code>${dealId}</code>\n` +
        `Buyer approved +${extraDays} extra day(s).`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });

  // ======================
  // Buyer declines extension
  // ======================
  bot.action(/EXT_DECLINE_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.buyer !== ctx.from.id) {
      return ctx.reply('Only the buyer can decline an extension.');
    }

    await ctx.editMessageText(`❌ Extension request declined.`, { parse_mode: 'HTML' });

    try {
      await bot.telegram.sendMessage(
        deal.seller,
        `❌ Buyer declined your extension request for deal <code>${dealId}</code>.`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });
};