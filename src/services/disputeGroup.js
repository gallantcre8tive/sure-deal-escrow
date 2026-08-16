const config = require('../config');

/**
 * Create a temporary invite link to the Dispute group
 * and notify Buyer + Seller + Admin
 */
async function createDisputeInvite(bot, deal) {
  try {
    // Generate a temporary invite link (valid for 1 hour, max 3 members)
    const expireDate = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now

    const invite = await bot.telegram.createChatInviteLink(config.DISPUTE_GROUP_ID, {
      member_limit: 5,
      expire_date: expireDate,
      name: `Dispute-${deal.dealId}`
    });

    const inviteLink = invite.invite_link;

    const message =
      `⚠️ <b>Dispute Opened</b>\n\n` +
      `Deal ID: <code>${deal.dealId}</code>\n` +
      `Amount: <b>${deal.amount} ${deal.currency}</b>\n\n` +
      `Please join the dispute group to discuss with the admin:\n\n` +
      `🔗 ${inviteLink}\n\n` +
      `This link will expire in 1 hour.`;

    // Send to Buyer
    if (deal.buyer) {
      await bot.telegram.sendMessage(deal.buyer, message, {
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
    }

    // Send to Seller
    if (deal.seller) {
      await bot.telegram.sendMessage(deal.seller, message, {
        parse_mode: 'HTML',
        disable_web_page_preview: true
      });
    }

    // Notify Admin
    await bot.telegram.sendMessage(
      config.ADMIN_ID,
      `⚠️ <b>Dispute Started</b>\n\n` +
      `Deal: <code>${deal.dealId}</code>\n` +
      `Buyer + Seller have been invited to the dispute group.\n\n` +
      `Invite link:\n${inviteLink}`,
      {
        parse_mode: 'HTML',
        disable_web_page_preview: true
      }
    );

    return { success: true, inviteLink };
  } catch (err) {
    console.error('Failed to create dispute invite:', err.message);

    // Fallback notification
    const fallbackMsg = `⚠️ Dispute opened for deal <code>${deal.dealId}</code>. Please contact the admin.`;

    if (deal.buyer) await bot.telegram.sendMessage(deal.buyer, fallbackMsg, { parse_mode: 'HTML' });
    if (deal.seller) await bot.telegram.sendMessage(deal.seller, fallbackMsg, { parse_mode: 'HTML' });

    return { success: false, error: err.message };
  }
}

module.exports = {
  createDisputeInvite
};