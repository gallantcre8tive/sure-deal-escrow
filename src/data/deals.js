const config = require('../config');
const { loadJSON, saveJSON } = require('./store');
const { STATUS } = require('../utils/constants');

let deals = loadJSON(config.DEALS_FILE, []);

/**
 * Persist current deals array to disk
 */
function save() {
  saveJSON(config.DEALS_FILE, deals);
}

/**
 * Get all deals
 */
function getAll() {
  return deals;
}

/**
 * Find a deal by ID
 */
function findById(dealId) {
  return deals.find(d => d.dealId === dealId) || null;
}

/**
 * Find deals belonging to a user (as buyer, seller or creator)
 */
function findByUser(userId) {
  const id = Number(userId);
  return deals.filter(d =>
    d.buyer === id ||
    d.seller === id ||
    d.creatorId === id
  );
}

/**
 * Create a new deal
 */
function create(dealData) {
  const deal = {
    dealId: dealData.dealId,
    creatorId: dealData.creatorId,
    buyer: dealData.buyer || null,
    seller: dealData.seller || null,
    counterpartyUsername: dealData.counterpartyUsername || null,
    amount: dealData.amount,
    currency: dealData.currency,
    network: dealData.network || null,
    description: dealData.description || '',
    days: dealData.days,
    status: dealData.status || STATUS.PENDING_ACCEPTANCE,
    paymentProof: null,
    deliveryFiles: [],
    createdAt: Date.now(),
    startedAt: null,
    deadline: null,
    disputedBy: null,
    payoutAddress: null,
    payoutNetwork: null,
    ...dealData
  };

  deals.push(deal);
  save();
  return deal;
}

/**
 * Update an existing deal
 */
function update(dealId, updates) {
  const index = deals.findIndex(d => d.dealId === dealId);
  if (index === -1) return null;

  deals[index] = { ...deals[index], ...updates };
  save();
  return deals[index];
}

/**
 * Delete a deal (rarely used)
 */
function remove(dealId) {
  const index = deals.findIndex(d => d.dealId === dealId);
  if (index === -1) return false;

  deals.splice(index, 1);
  save();
  return true;
}

/**
 * Reload deals from disk (useful after external changes)
 */
function reload() {
  deals = loadJSON(config.DEALS_FILE, []);
}

module.exports = {
  getAll,
  findById,
  findByUser,
  create,
  update,
  remove,
  reload,
  save
};