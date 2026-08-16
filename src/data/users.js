const config = require('../config');
const { loadJSON, saveJSON } = require('./store');

let users = loadJSON(config.USERS_FILE, {});

/**
 * Persist users to disk
 */
function save() {
  saveJSON(config.USERS_FILE, users);
}

/**
 * Get or create a user record
 */
function getOrCreate(ctx) {
  const id = String(ctx.from.id);

  if (!users[id]) {
    users[id] = {
      id: Number(ctx.from.id),
      username: ctx.from.username || null,
      firstName: ctx.from.first_name || '',
      lastName: ctx.from.last_name || '',
      createdAt: Date.now(),
      dealsCount: 0
    };
    save();
  } else {
    // Keep username & name up to date
    users[id].username = ctx.from.username || users[id].username;
    users[id].firstName = ctx.from.first_name || users[id].firstName;
    users[id].lastName = ctx.from.last_name || users[id].lastName;
    save();
  }

  return users[id];
}

/**
 * Find user by Telegram ID
 */
function findById(userId) {
  return users[String(userId)] || null;
}

/**
 * Find user by username (without @)
 */
function findByUsername(username) {
  if (!username) return null;
  const clean = username.replace(/^@/, '').toLowerCase();
  return Object.values(users).find(u => 
    u.username && u.username.toLowerCase() === clean
  ) || null;
}

/**
 * Update a user
 */
function update(userId, updates) {
  const id = String(userId);
  if (!users[id]) return null;

  users[id] = { ...users[id], ...updates };
  save();
  return users[id];
}

/**
 * Get all users
 */
function getAll() {
  return users;
}

/**
 * Reload from disk
 */
function reload() {
  users = loadJSON(config.USERS_FILE, {});
}

module.exports = {
  getOrCreate,
  findById,
  findByUsername,
  update,
  getAll,
  reload,
  save
};