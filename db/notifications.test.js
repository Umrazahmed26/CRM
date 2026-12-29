const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');
const ledgerRepo = require('./ledger');
const vouchersRepo = require('./vouchers');
const { emailWorker } = require('./notifications');

test('outbox queueing and email worker', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  t.mock.method(console, 'warn', () => {});
  const parties = partiesRepo(db);
  parties.save(null, { name: 'Both', type: 'client', email: 'a@example.com', whatsapp_number: '900' });
  parties.save(null, { name: 'None', type: 'vendor' });
  const [both, none] = parties.list().map((p) => p.id);
  const ledger = ledgerRepo(db);
  const add = (party_id) => ledger.add({ entry_type: 'credit', amount: '5', party_id, entry_date: '2026-04-01' });
  const rows = () => db.prepare('SELECT channel, status, retry_count FROM notifications_outbox ORDER BY id').all();
  const email = () => rows()[0];

  add(none);
  add(both);
  assert.deepStrictEqual(rows().map((r) => r.channel), ['email', 'whatsapp']);

  let error = null;
  const mails = [];
  const run = emailWorker(db, {
    from: 'me@example.com',
    vouchers: vouchersRepo(db, path.join(dir, 'vouchers')),
    transport: { sendMail: async (mail) => { if (error) throw error; mails.push(mail); } },
  });

  error = Object.assign(new Error('offline'), { code: 'ESOCKET' });
  for (let i = 0; i < 7; i++) await run();
  assert.deepStrictEqual(email(), { channel: 'email', status: 'pending', retry_count: 0 });

  error = Object.assign(new Error('bad address'), { code: 'EENVELOPE', responseCode: 550 });
  for (let i = 0; i < 5; i++) await run();
  assert.deepStrictEqual(email(), { channel: 'email', status: 'failed', retry_count: 5 });

  error = null;
  add(both);
  await Promise.all([run(), run()]); // overlapping runs send once
  await run();
  assert.strictEqual(mails.length, 1);
  assert.strictEqual(mails[0].to, 'a@example.com');
  assert.ok(fs.existsSync(mails[0].attachments[0].path));
  assert.deepStrictEqual(rows().map((r) => r.status), ['failed', 'pending', 'sent', 'pending']);
});
