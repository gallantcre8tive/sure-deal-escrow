const deals = require('../data/deals');
const config = require('../config');
const { STATUS } = require('../utils/constants');

module.exports = (bot) => {

  // Middleware-style check (used inside each command)
  function isAdmin(ctx) {
    return ctx.from.id === config.ADMIN_ID;
  }

  // ======================
  // /dealinfo <dealId>
  // ======================
  bot.command('dealinfo', async (ctx) => {
    if (!isAdmin(ctx)) return;

    const parts = ctx.message.text.split(/\s+/);
    const dealId = parts[1];

    if (!dealId) {
      return ctx.reply('Usage: /dealinfo <dealId>');
    }

    const deal = deals.findById(dealId);
    if (!deal) {
      return ctx.reply('Deal not found.');
    }

    const text =
      `📄 *Deal Info*\n\n` +
      `\`\`\`json\n${JSON.stringify(deal, null, 2)}\n\`\`\``;

    await ctx.reply(text, { parse_mode: 'Markdown' });
  });

  // ======================
  // /release <dealId>
  // Force release to seller
  // ======================
  bot.command('release', async (ctx) => {
    if (!isAdmin(ctx)) return;

    const dealId = ctx.message.text.split(/\s+/)[1];
    if (!dealId) return ctx.reply('Usage: /release <dealId>');

    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, { status: STATUS.COMPLETED });

    await ctx.reply(`✅ Deal \`${dealId}\` has been force-released to the seller.`, {
      parse_mode: 'Markdown'
    });

    // Notify seller to submit payout address
    if (deal.seller) {
      try {
        await bot.telegram.sendMessage(
          deal.seller,
          `🎉 Admin has released the funds for deal \`${dealId}\`.\n\n` +
          `Please submit your payout details:\n` +
          `\`PAYOUT ${dealId} <wallet_address> <network>\``,
          { parse_mode: 'Markdown' }
        );
      } catch (e) {
        console.error(e.message);
      }
    }
  });

  // ======================
  // /refund <dealId>
  // Force refund to buyer
  // ======================
  bot.command('refund', async (ctx) => {
    if (!isAdmin(ctx)) return;

    const dealId = ctx.message.text.split(/\s+/)[1];
    if (!dealId) return ctx.reply('Usage: /refund <dealId>');

    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, { status: STATUS.REFUNDED });

    await ctx.reply(`✅ Deal \`${dealId}\` has been force-refunded to the buyer.`, {
      parse_mode: 'Markdown'
    });

    // Ask buyer for refund wallet
    if (deal.buyer) {
      try {
        await bot.telegram.sendMessage(
          deal.buyer,
          `🔴 Admin has approved a refund for deal \`${dealId}\`.\n\n` +
          `Please submit your refund wallet:\n` +
          `\`REFUND_WALLET ${dealId} <wallet_address> <network>\``,
          { parse_mode: 'Markdown' }
        );
      } catch (e) {
        console.error(e.message);
      }
    }
  });

  // ======================
  // /dispute <dealId>
  // Force a deal into dispute
  // ======================
  bot.command('dispute', async (ctx) => {
    if (!isAdmin(ctx)) return;

    const dealId = ctx.message.text.split(/\s+/)[1];
    if (!dealId) return ctx.reply('Usage: /dispute <dealId>');

    const deal = deals.findById(dealId);
    if (!deal) return ctx.reply('Deal not found.');

    deals.update(dealId, {
      status: STATUS.DISPUTE,
      disputedBy: config.ADMIN_ID
    });

    await ctx.reply(`⚠️ Deal \`${dealId}\` has been forced into dispute status.`, {
      parse_mode: 'Markdown'
    });
  });
};