const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');
const ledgerRepo = require('./ledger');

test('ledger running balance, filters and validation', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  const parties = partiesRepo(db);
  const ledger = ledgerRepo(db);
  parties.save(null, { name: 'A', type: 'client' });
  parties.save(null, { name: 'B', type: 'vendor' });
  const [a, b] = parties.list().map((p) => p.id);
  const balances = (filters) => ledger.list(filters).map((e) => e.running_balance);
  const add = (entry_type, amount, party_id, entry_date) => ledger.add({ entry_type, amount, party_id, entry_date });

  add('credit', '100.10', a, '2026-03-01');
  add('debit', '0.20', a, '2026-03-02');
  add('debit', '50', b, '2026-03-02');
  assert.deepStrictEqual(balances({ party_id: a }), [100.1, 99.9]);
  assert.deepStrictEqual(balances({ party_id: b }), [-50]);

  add('credit', '10', a, '2026-02-01'); // back-dated: later balances shift
  assert.deepStrictEqual(balances({ party_id: a }), [10, 110.1, 109.9]);
  assert.deepStrictEqual(balances({ project_id: 999 }), []);

  assert.throws(() => add('credit', '0.001', a, '2026-03-01'), /Amount/);
  assert.throws(() => add('gift', '1', a, '2026-03-01'), /Type/);
  assert.throws(() => add('credit', '1', '', '2026-03-01'), /party/);
  assert.throws(() => add('credit', '1', a, ''), /date/);
  assert.throws(() => add('credit', '1', 999, '2026-03-01'), /FOREIGN KEY/);
  assert.strictEqual(ledger.list().length, 4);
});
