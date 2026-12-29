const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');
const ledgerRepo = require('./ledger');
const vouchersRepo = require('./vouchers');

test('voucher numbers, PDF files and recovery', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  partiesRepo(db).save(null, { name: 'A', type: 'client' });
  const ledger = ledgerRepo(db);
  const vouchers = vouchersRepo(db, path.join(dir, 'vouchers'));
  const add = (entry_type) => ledger.add({ entry_type, amount: '5', party_id: 1, entry_date: '2026-04-01' });
  const numbers = () => db.prepare('SELECT voucher_number FROM vouchers ORDER BY id').pluck().all();

  const first = add('credit');
  add('debit');
  add('credit');
  assert.deepStrictEqual(numbers(), ['RV-2026-0001', 'PV-2026-0001', 'RV-2026-0002']);

  const file = await vouchers.pdfFor(first);
  assert.strictEqual(fs.readFileSync(file).subarray(0, 4).toString(), '%PDF');
  assert.strictEqual(db.prepare('SELECT pdf_path FROM vouchers WHERE ledger_entry_id = ?').pluck().get(first), file);
  fs.rmSync(file);
  assert.strictEqual(await vouchers.pdfFor(first), file); // rebuilt with the same number
  assert.strictEqual(numbers().length, 3);

  // An entry saved before vouchers existed gets one when first viewed.
  const old = db.prepare("INSERT INTO ledger_entries (entry_type, amount, party_id, entry_date) VALUES ('debit', 1, 1, '2025-01-01')").run().lastInsertRowid;
  assert.match(await vouchers.pdfFor(old), /PV-2025-0002\.pdf$/);
});
