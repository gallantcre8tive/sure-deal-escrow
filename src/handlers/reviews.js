const { Markup } = require('telegraf');
const reviews = require('../data/reviews');
const { ACTIONS } = require('../utils/constants');

module.exports = (bot) => {

  // ======================
  // /stats command
  // ======================
  bot.command('stats', async (ctx) => {
    const stats = reviews.getStats();

    let message = `📊 <b>Sure Deal Escrow – Platform Stats</b>\n\n`;

    if (stats.total === 0) {
      message += `⭐ Average Rating: No reviews yet\n💬 Total Reviews: 0`;
    } else {
      message += `⭐ Average Rating: <b>${stats.average} / 5.0</b>\n` +
                 `💬 Total Verified Reviews: <b>${stats.total}</b>`;
    }

    await ctx.reply(message, { parse_mode: 'HTML' });
  });

  // ======================
  // SHOW_STATS button
  // ======================
  bot.action(ACTIONS.SHOW_STATS, async (ctx) => {
    await ctx.answerCbQuery();

    const stats = reviews.getStats();

    let message = `📊 <b>Sure Deal Escrow – Platform Stats</b>\n\n`;

    if (stats.total === 0) {
      message += `⭐ Average Rating: No reviews yet\n💬 Total Reviews: 0`;
    } else {
      message += `⭐ Average Rating: <b>${stats.average} / 5.0</b>\n` +
                 `💬 Total Verified Reviews: <b>${stats.total}</b>`;
    }

    await ctx.reply(message, { parse_mode: 'HTML' });
  });

  // ======================
  // User clicks a star rating
  // ======================
  bot.action(/REVIEW_(.+)_(1|2|3|4|5)/, async (ctx) => {
    try {
      await ctx.answerCbQuery();
    } catch (err) {
      // Ignore "query is too old" errors
    }

    const dealId = ctx.match[1];
    const rating = Number(ctx.match[2]);
    const userId = ctx.from.id;

    // Prevent double review
    if (reviews.hasReviewed(dealId, userId)) {
      return ctx.reply('You have already reviewed this deal.');
    }

    // Save rating temporarily in session
    ctx.session = ctx.session || {};
    ctx.session.pendingReview = {
      dealId,
      rating,
      userId
    };

    try {
      await ctx.editMessageText(
        `⭐ You selected <b>${rating} star${rating > 1 ? 's' : ''}</b> for deal <code>${dealId}</code>.\n\n` +
        `Would you like to leave a written review?\n\n` +
        `Type your experience below, or type <code>skip</code> to submit only the rating.`,
        { parse_mode: 'HTML' }
      );
    } catch (err) {
      // Message might be too old to edit
      await ctx.reply(
        `⭐ You selected <b>${rating} star${rating > 1 ? 's' : ''}</b>.\n\n` +
        `Type your written review now, or type <code>skip</code>.`,
        { parse_mode: 'HTML' }
      );
    }
  });

  // ======================
  // Receive written review or "skip"
  // ======================
  bot.on('text', async (ctx, next) => {
    if (!ctx.session?.pendingReview) return next();

    const { dealId, rating, userId } = ctx.session.pendingReview;
    const text = ctx.message.text.trim();

    let reviewText = null;

    if (text.toLowerCase() !== 'skip') {
      if (text.length < 3) {
        return ctx.reply('Review is too short. Please write a bit more, or type <code>skip</code>.', {
          parse_mode: 'HTML'
        });
      }
      reviewText = text;
    }

    // Save the full review
    reviews.addReview({
      dealId,
      userId,
      rating,
      text: reviewText,
      timestamp: Date.now()
    });

    delete ctx.session.pendingReview;

    const stats = reviews.getStats();

    let reply =
      `🎉 <b>Thank you for your review!</b>\n\n` +
      `Rating: ${'⭐'.repeat(rating)}\n`;

    if (reviewText) {
      reply += `Your comment: <i>"${reviewText}"</i>\n\n`;
    }

    reply += `📈 Platform now has <b>${stats.total}</b> reviews\n` +
             `⭐ Average score: <b>${stats.average} / 5.0</b>`;

    await ctx.reply(reply, { parse_mode: 'HTML' });
  });
};