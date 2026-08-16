const fs = require('fs');
const path = require('path');

/**
 * Load JSON file. If it doesn't exist, create it with the default value.
 * @param {string} filePath 
 * @param {any} defaultValue 
 * @returns {any}
 */
function loadJSON(filePath, defaultValue = null) {
  try {
    if (!fs.existsSync(filePath)) {
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), 'utf8');
      return structuredClone(defaultValue);
    }

    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`Error loading ${filePath}:`, err.message);
    return structuredClone(defaultValue);
  }
}

/**
 * Save data to a JSON file
 * @param {string} filePath 
 * @param {any} data 
 */
function saveJSON(filePath, data) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error(`Error saving ${filePath}:`, err.message);
  }
}

module.exports = {
  loadJSON,
  saveJSON
};