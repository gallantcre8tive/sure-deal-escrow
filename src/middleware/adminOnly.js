const config = require('../config');

/**
 * Middleware that only allows the admin to proceed
 */
function adminOnly() {
  return async (ctx, next) => {
    if (ctx.from?.id !== config.ADMIN_ID) {
      await ctx.reply('❌ This command is only available to the admin.');
      return;
    }
    return next();
  };
}

module.exports = adminOnly;