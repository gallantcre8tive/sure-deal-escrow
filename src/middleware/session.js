/**
 * Optional extra session helpers
 * (Telegraf already provides session middleware in bot.js)
 * This file is kept for future extensions.
 */

function clearCreatingSession(ctx) {
  if (ctx.session?.creating) {
    delete ctx.session.creating;
  }
}

function clearAwaitingProof(ctx) {
  if (ctx.session?.awaitingProof) {
    delete ctx.session.awaitingProof;
  }
}

function clearAwaitingDelivery(ctx) {
  if (ctx.session?.awaitingDelivery) {
    delete ctx.session.awaitingDelivery;
  }
}

module.exports = {
  clearCreatingSession,
  clearAwaitingProof,
  clearAwaitingDelivery
};