// Deal statuses
const STATUS = {
  PENDING_ACCEPTANCE: 'pending_acceptance',
  AWAITING_PAYMENT: 'awaiting_payment',
  WAITING_PAYMENT: 'waiting_payment',       // buyer marked as paid, waiting admin confirmation
  IN_PROGRESS: 'in_progress',
  DELIVERED: 'delivered',
  DISPUTE: 'dispute',
  COMPLETED: 'completed',
  REFUNDED: 'refunded',
  CANCELLED: 'cancelled'
};

// Supported currencies
const CURRENCIES = ['USDT', 'BTC', 'ETH', 'SOL', 'LTC'];

// Networks per currency
const NETWORKS = {
  USDT: ['TRC20', 'ERC20', 'BEP20', 'Solana'],
  BTC: ['Bitcoin'],
  ETH: ['ERC20'],
  SOL: ['Solana'],
  LTC: ['Litecoin']
};

// Callback data prefixes (used in inline buttons)
const ACTIONS = {
  CREATE_DEAL: 'CREATE_DEAL',
  MY_DEALS: 'MY_DEALS',
  SHOW_STATS: 'SHOW_STATS',
  ACCEPT_DEAL: 'ACCEPT_DEAL_',
  DECLINE_DEAL: 'DECLINE_DEAL_',
  MARK_PAID: 'MARK_PAID_',
  CONFIRM_PAY: 'CONFIRM_PAY_',
  REJECT_PAY: 'REJECT_PAY_',
  DELIVER_WORK: 'DELIVER_WORK_',
  ACCEPT_DELIVERY: 'ACCEPT_DELIVERY_',
  OPEN_DISPUTE: 'OPEN_DISPUTE_',
  REQUEST_EXTENSION: 'REQUEST_EXTENSION_',
  RESOLVE_REFUND: 'RESOLVE_REFUND_',
  RESOLVE_RELEASE: 'RESOLVE_RELEASE_',
  REVIEW: 'REVIEW_'
};

module.exports = {
  STATUS,
  CURRENCIES,
  NETWORKS,
  ACTIONS
};