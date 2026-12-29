const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');

test('parties add, edit, delete and validation', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  const parties = partiesRepo(db);

  parties.save(null, { name: ' Asha ', type: 'client', phone: '' });
  const [added] = parties.list();
  assert.strictEqual(added.name, 'Asha');
  assert.strictEqual(added.phone, null);

  parties.save(added.id, { name: 'Asha K', type: 'vendor' });
  assert.strictEqual(parties.list()[0].type, 'vendor');

  assert.throws(() => parties.save(null, { name: ' ', type: 'client' }), /Name is required/);
  assert.throws(() => parties.save(null, { name: 'X', type: 'boss' }), /Type must be/);
  assert.throws(() => parties.save(999, { name: 'X', type: 'client' }), /no longer exists/);

  db.prepare("INSERT INTO ledger_entries (entry_type, amount, party_id) VALUES ('debit', 1, ?)").run(added.id);
  assert.throws(() => parties.remove(added.id), /cannot be deleted/);
  db.exec('DELETE FROM ledger_entries');
  parties.remove(added.id);
  assert.strictEqual(parties.list().length, 0);
});
