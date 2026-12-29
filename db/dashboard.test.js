const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');
const projectsRepo = require('./projects');
const ledgerRepo = require('./ledger');
const dashboardRepo = require('./dashboard');

test('dashboard totals, dues, payables and project net', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  const parties = partiesRepo(db);
  const projects = projectsRepo(db);
  const ledger = ledgerRepo(db);
  const dashboard = dashboardRepo(db);

  assert.strictEqual(dashboard.summary().cash, 0);

  parties.save(null, { name: 'Client', type: 'client' });
  parties.save(null, { name: 'Vendor', type: 'vendor' });
  parties.save(null, { name: 'Walk-in', type: 'vendor' });
  const [client, vendor, walkIn] = parties.list().map((p) => p.id);
  projects.save(null, { name: 'Tower', status: 'ongoing', contract_value: '1000' });
  const [tower] = projects.list().map((p) => p.id);
  projects.addParty(tower, { party_id: client, role: 'owner' });
  projects.addParty(tower, { party_id: client, role: 'payer' }); // contract counts once
  projects.addParty(tower, { party_id: vendor, role: 'steel', agreed_rate: '300' });
  projects.addParty(tower, { party_id: vendor, role: 'cement', agreed_rate: '200' });

  const add = (entry_type, amount, party_id, project_id) =>
    ledger.add({ entry_type, amount, party_id, project_id, entry_date: '2026-03-01' });
  add('credit', '400.10', client, tower);
  add('credit', '100', client); // no project: still reduces the client's due
  add('debit', '150', vendor, tower);
  add('debit', '20', walkIn);

  assert.deepStrictEqual(dashboard.summary(), {
    cash: 330.1,
    clients: [{ name: 'Client', agreed: 1000, settled: 500.1, outstanding: 499.9 }],
    vendors: [
      { name: 'Vendor', agreed: 500, settled: 150, outstanding: 350 },
      { name: 'Walk-in', agreed: null, settled: 20, outstanding: null },
    ],
    projects: [
      { name: 'Tower', received: 400.1, paid: 150, net: 250.1 },
      { name: null, received: 100, paid: 20, net: 80 },
    ],
  });

  projects.addParty(tower, { party_id: vendor, role: 'sand' }); // no amount: payable is unknown
  assert.strictEqual(dashboard.summary().vendors[0].outstanding, null);
});
