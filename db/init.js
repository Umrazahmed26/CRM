const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');

// schema.sql is idempotent (IF NOT EXISTS / OR IGNORE), so it is safe to run on every launch.
// shortcut: no migrations; add PRAGMA user_version once an existing table has to change.
module.exports = function initDb(userDataDir) {
  fs.mkdirSync(userDataDir, { recursive: true });
  const db = new Database(path.join(userDataDir, 'crm.db'));
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  return db;
};
