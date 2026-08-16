const { Markup } = require('telegraf');
const deals = require('../data/deals');
const users = require('../data/users');
const { generateDealId, isPositiveNumber, isPositiveInteger, truncate, getFeeBreakdown } = require('../utils/helpers');
const { STATUS, CURRENCIES, NETWORKS, ACTIONS } = require('../utils/constants');
const config = require('../config');
const walletService = require('../services/wallet');

module.exports = (bot) => {

  // ======================
  // /newdeal command
  // ======================
  bot.command('newdeal', async (ctx) => {
    users.getOrCreate(ctx);
    ctx.session = ctx.session || {};
    ctx.session.creating = { step: 'counterparty' };
    await ctx.reply('Enter the counterparty’s Telegram username (without @):');
  });

  // ======================
  // Deal creation wizard
  // ======================
  bot.on('text', async (ctx, next) => {
    if (!ctx.session?.creating) return next();

    const step = ctx.session.creating.step;
    const text = ctx.message.text.trim();

    // Step 1: Counterparty username
    if (step === 'counterparty') {
      const username = text.replace(/^@/, '');
      if (username.length < 3) {
        return ctx.reply('Username is too short. Please try again:');
      }
      ctx.session.creating.counterparty = username;
      ctx.session.creating.step = 'amount';
      return ctx.reply('Enter the deal amount (numbers only, e.g. 150 or 0.05):');
    }

    // Step 2: Amount
    if (step === 'amount') {
      if (!isPositiveNumber(text)) {
        return ctx.reply('Invalid amount. Please enter a positive number:');
      }
      ctx.session.creating.amount = parseFloat(text);
      ctx.session.creating.step = 'currency';

      const buttons = CURRENCIES.map(c => Markup.button.callback(c, `CUR_${c}`));
      return ctx.reply('Select the cryptocurrency:', Markup.inlineKeyboard([
        buttons.slice(0, 3),
        buttons.slice(3)
      ]));
    }

    // Step 4: Description
    if (step === 'description') {
      if (text.length < 5) {
        return ctx.reply('Description is too short. Please provide more details:');
      }
      ctx.session.creating.description = text;
      ctx.session.creating.step = 'days';
      return ctx.reply('Enter the delivery timeframe in days (e.g. 3):');
    }

    // Step 5: Days → Create the deal
    if (step === 'days') {
      if (!isPositiveInteger(text)) {
        return ctx.reply('Please enter a valid positive whole number of days:');
      }

      const days = parseInt(text, 10);
      const data = ctx.session.creating;

      const dealId = generateDealId();
      const creatorId = ctx.from.id;

      const newDeal = deals.create({
        dealId,
        creatorId,
        buyer: creatorId,
        seller: null,
        counterpartyUsername: data.counterparty,
        amount: data.amount,
        currency: data.currency,
        network: data.network || null,
        description: data.description,
        days,
        status: STATUS.PENDING_ACCEPTANCE
      });

      delete ctx.session.creating;

      // Get bot username for deep link
      const me = await ctx.telegram.getMe();
      const botUsername = me.username;
      const inviteLink = `https://t.me/${botUsername}?start=accept_${dealId}`;

      const fee = getFeeBreakdown(newDeal.amount);

      await ctx.reply(
        `✅ <b>Deal created successfully!</b>\n\n` +
        `🆔 Deal ID: <code>${dealId}</code>\n` +
        `💰 Amount: <b>${newDeal.amount} ${newDeal.currency}</b>` +
        (newDeal.network ? ` (${newDeal.network})` : '') + `\n` +
        `📉 Platform Fee (5%): <b>${fee.feeAmount} ${newDeal.currency}</b>\n` +
        `💵 Seller will receive: <b>${fee.sellerReceives} ${newDeal.currency}</b>\n\n` +
        `👤 Counterparty: @${newDeal.counterpartyUsername}\n` +
        `📝 Description: ${truncate(newDeal.description, 120)}\n` +
        `⏳ Timeframe: ${newDeal.days} day(s)\n\n` +
        `Status: <b>Pending Acceptance</b>\n\n` +
        `🔗 <b>Send this link to the seller:</b>\n` +
        `${inviteLink}\n\n` +
        `When they click the link, they will be able to Accept or Decline the deal.`,
        {
          parse_mode: 'HTML',
          disable_web_page_preview: true
        }
      );

      // Notify admin
      try {
        await bot.telegram.sendMessage(
          config.ADMIN_ID,
          `🆕 <b>New Deal Created</b>\n\n` +
          `Deal ID: <code>${dealId}</code>\n` +
          `Creator: ${ctx.from.id} (@${ctx.from.username || 'N/A'})\n` +
          `Counterparty: @${newDeal.counterpartyUsername}\n` +
          `Amount: ${newDeal.amount} ${newDeal.currency}` +
          (newDeal.network ? ` (${newDeal.network})` : '') + `\n` +
          `Seller will receive: ${fee.sellerReceives} ${newDeal.currency} (after 5% fee)`,
          { parse_mode: 'HTML' }
        );
      } catch (e) {
        console.error('Failed to notify admin:', e.message);
      }

      return;
    }

    return next();
  });

  // ======================
  // Currency selection
  // ======================
  bot.action(/CUR_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}
    if (!ctx.session?.creating) return;

    const currency = ctx.match[1];
    ctx.session.creating.currency = currency;

    const networks = NETWORKS[currency] || [];

    if (networks.length > 1) {
      ctx.session.creating.step = 'network';
      const buttons = networks.map(n => Markup.button.callback(n, `NET_${n}`));
      await ctx.editMessageText(
        `Selected: <b>${currency}</b>\n\nNow choose the network:`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard(buttons.map(b => [b]))
        }
      );
    } else {
      ctx.session.creating.network = networks[0] || null;
      ctx.session.creating.step = 'description';
      await ctx.editMessageText(
        `Selected: <b>${currency}</b>${networks[0] ? ` (${networks[0]})` : ''}\n\n` +
        `Now enter a short description of the work / deliverable:`,
        { parse_mode: 'HTML' }
      );
    }
  });

  // ======================
  // Network selection
  // ======================
  bot.action(/NET_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}
    if (!ctx.session?.creating) return;

    ctx.session.creating.network = ctx.match[1];
    ctx.session.creating.step = 'description';

    await ctx.editMessageText(
      `Selected: <b>${ctx.session.creating.currency}</b> (${ctx.session.creating.network})\n\n` +
      `Now enter a short description of the work / deliverable:`,
      { parse_mode: 'HTML' }
    );
  });

  // ======================
  // ACCEPT DEAL
  // ======================
  bot.action(/ACCEPT_DEAL_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.status !== STATUS.PENDING_ACCEPTANCE) {
      return ctx.reply(`This deal can no longer be accepted.\nCurrent status: ${deal.status}`);
    }

    if (deal.creatorId === ctx.from.id) {
      return ctx.reply('You cannot accept your own deal.');
    }

    // Update deal
    deals.update(dealId, {
      seller: ctx.from.id,
      status: STATUS.AWAITING_PAYMENT
    });

    await ctx.editMessageText(
      `✅ <b>Deal Accepted!</b>\n\n` +
      `Deal <code>${dealId}</code> is now waiting for payment from the buyer.`,
      { parse_mode: 'HTML' }
    );

    // ===== Send deposit address + fee info to BUYER =====
    try {
      const fee = getFeeBreakdown(deal.amount);
      const addressInfo = walletService.getDepositAddress(deal.currency, deal.network);

      await bot.telegram.sendMessage(
        deal.buyer,
        `✅ <b>Seller has accepted the deal!</b>\n\n` +
        `🆔 Deal ID: <code>${dealId}</code>\n\n` +
        `💰 Amount to send: <b>${deal.amount} ${deal.currency}</b>\n` +
        `📉 Platform Fee (5%): ${fee.feeAmount} ${deal.currency} <i>(deducted from seller)</i>\n` +
        `💵 Seller will receive: <b>${fee.sellerReceives} ${deal.currency}</b>\n\n` +
        `Please send the <b>exact amount</b> to this address:\n\n` +
        `<code>${addressInfo.address}</code>\n\n` +
        `Network: <b>${addressInfo.network}</b>\n\n` +
        `⚠️ Send only ${deal.currency} on the correct network.\n` +
        `After you have sent the payment, click the button below.`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('✅ I Have Paid – Upload Proof', `MARK_PAID_${dealId}`)]
          ])
        }
      );
    } catch (err) {
      console.error('Failed to send deposit address:', err.message);
      await bot.telegram.sendMessage(
        deal.buyer,
        `✅ Seller accepted deal <code>${dealId}</code>.\n\n` +
        `There was a problem generating the deposit address. Please contact admin.`,
        { parse_mode: 'HTML' }
      );
    }
  });

  // ======================
  // DECLINE DEAL
  // ======================
  bot.action(/DECLINE_DEAL_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');
    if (deal.status !== STATUS.PENDING_ACCEPTANCE) {
      return ctx.reply('This deal can no longer be declined.');
    }

    deals.update(dealId, { status: STATUS.CANCELLED });

    await ctx.editMessageText(
      `❌ You have declined deal <code>${dealId}</code>.`,
      { parse_mode: 'HTML' }
    );

    try {
      await bot.telegram.sendMessage(
        deal.buyer,
        `❌ The seller has declined deal <code>${dealId}</code>.`,
        { parse_mode: 'HTML' }
      );
    } catch (e) {}
  });

  // ======================
  // /mydeals command
  // ======================
  bot.command('mydeals', async (ctx) => {
    users.getOrCreate(ctx);
    const myDeals = deals.findByUser(ctx.from.id);

    if (!myDeals.length) {
      return ctx.reply('You have no deals yet.\n\nUse /newdeal to create one.');
    }

    const latest = myDeals.slice(-8).reverse();

    for (const d of latest) {
      const role = d.buyer === ctx.from.id ? 'Buyer' :
                   d.seller === ctx.from.id ? 'Seller' : 'Creator';

      await ctx.reply(
        `🆔 <b>${d.dealId}</b>\n` +
        `Role: ${role}\n` +
        `Status: <code>${d.status}</code>\n` +
        `Amount: ${d.amount} ${d.currency}` +
        (d.network ? ` (${d.network})` : '') + `\n` +
        `Desc: ${truncate(d.description, 80)}`,
        {
          parse_mode: 'HTML',
          ...Markup.inlineKeyboard([
            [Markup.button.callback('📄 Details', `DEALINFO_${d.dealId}`)]
          ])
        }
      );
    }
  });

  // ======================
  // Deal Info button
  // ======================
  bot.action(/DEALINFO_(.+)/, async (ctx) => {
    try { await ctx.answerCbQuery(); } catch (e) {}

    const dealId = ctx.match[1];
    const deal = deals.findById(dealId);

    if (!deal) return ctx.reply('Deal not found.');

    const isParty = deal.buyer === ctx.from.id ||
                    deal.seller === ctx.from.id ||
                    deal.creatorId === ctx.from.id;
    const isAdmin = ctx.from.id === config.ADMIN_ID;

    if (!isParty && !isAdmin) {
      return ctx.reply('You are not allowed to view this deal.');
    }

    const fee = getFeeBreakdown(deal.amount);

    await ctx.reply(
      `📄 <b>Deal Details</b>\n\n` +
      `🆔 ID: <code>${deal.dealId}</code>\n` +
      `Status: <code>${deal.status}</code>\n` +
      `Amount: <b>${deal.amount} ${deal.currency}</b>` +
      (deal.network ? ` (${deal.network})` : '') + `\n` +
      `Platform Fee (5%): ${fee.feeAmount} ${deal.currency}\n` +
      `Seller Receives: <b>${fee.sellerReceives} ${deal.currency}</b>\n\n` +
      `Buyer: ${deal.buyer || '—'}\n` +
      `Seller: ${deal.seller || '—'}\n` +
      `Counterparty: @${deal.counterpartyUsername || '—'}\n` +
      `Description: ${deal.description}\n` +
      `Timeframe: ${deal.days} day(s)\n` +
      `Created: ${new Date(deal.createdAt).toLocaleString()}`,
      { parse_mode: 'HTML' }
    );
  });
};