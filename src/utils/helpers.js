const { v4: uuidv4 } = require('uuid');
const config = require('../config');

/**
 * Generate a short unique deal ID
 */
function generateDealId() {
  return uuidv4().split('-')[0];
}

/**
 * Format a timestamp to readable date
 */
function formatDate(timestamp) {
  if (!timestamp) return '—';
  return new Date(timestamp).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Escape special characters (kept for compatibility)
 */
function escapeMarkdown(text = '') {
  return String(text)
    .replace(/_/g, '\\_')
    .replace(/\*/g, '\\*')
    .replace(/\[/g, '\\[')
    .replace(/`/g, '\\`');
}

/**
 * Validate positive number
 */
function isPositiveNumber(value) {
  const num = parseFloat(value);
  return !isNaN(num) && num > 0;
}

/**
 * Validate positive integer
 */
function isPositiveInteger(value) {
  const num = parseInt(value, 10);
  return !isNaN(num) && num > 0 && Number.isInteger(num);
}

/**
 * Truncate long text
 */
function truncate(text = '', maxLength = 100) {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}

/**
 * Calculate platform fee
 * @param {number} amount 
 * @param {number} percent - optional, defaults to config
 */
function calculateFee(amount, percent = config.PLATFORM_FEE_PERCENT) {
  return +(amount * (percent / 100)).toFixed(8);
}

/**
 * Calculate how much the seller will actually receive
 * (Amount - Platform Fee)
 */
function calculateSellerReceives(amount, percent = config.PLATFORM_FEE_PERCENT) {
  const fee = calculateFee(amount, percent);
  return +(amount - fee).toFixed(8);
}

/**
 * Get a clear fee breakdown object
 */
function getFeeBreakdown(amount) {
  const feePercent = config.PLATFORM_FEE_PERCENT;
  const feeAmount = calculateFee(amount, feePercent);
  const sellerReceives = calculateSellerReceives(amount, feePercent);

  return {
    originalAmount: amount,
    feePercent,
    feeAmount,
    sellerReceives
  };
}

module.exports = {
  generateDealId,
  formatDate,
  escapeMarkdown,
  isPositiveNumber,
  isPositiveInteger,
  truncate,
  calculateFee,
  calculateSellerReceives,
  getFeeBreakdown
};