const config = require('../config');
const { loadJSON, saveJSON } = require('./store');

let reviewsData = loadJSON(config.REVIEWS_FILE, { reviews: [] });

/**
 * Persist reviews to disk
 */
function save() {
  saveJSON(config.REVIEWS_FILE, reviewsData);
}

/**
 * Add a new review (supports optional written text)
 */
function addReview({ dealId, userId, rating, text = null }) {
  const review = {
    dealId,
    userId: Number(userId),
    rating: Number(rating),
    text: text || null,
    timestamp: Date.now()
  };

  reviewsData.reviews.push(review);
  save();
  return review;
}

/**
 * Get all reviews
 */
function getAll() {
  return reviewsData.reviews;
}

/**
 * Get statistics
 */
function getStats() {
  const list = reviewsData.reviews;
  const total = list.length;

  if (total === 0) {
    return {
      total: 0,
      average: null,
      sum: 0
    };
  }

  const sum = list.reduce((acc, r) => acc + r.rating, 0);
  const average = +(sum / total).toFixed(2);

  return {
    total,
    average,
    sum
  };
}

/**
 * Check if a user already reviewed a specific deal
 */
function hasReviewed(dealId, userId) {
  return reviewsData.reviews.some(
    r => r.dealId === dealId && r.userId === Number(userId)
  );
}

/**
 * Reload from disk
 */
function reload() {
  reviewsData = loadJSON(config.REVIEWS_FILE, { reviews: [] });
}

module.exports = {
  addReview,
  getAll,
  getStats,
  hasReviewed,
  reload,
  save
};