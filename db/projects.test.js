const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const initDb = require('./init');
const partiesRepo = require('./parties');
const projectsRepo = require('./projects');

test('projects add, edit, validation and party links', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-'));
  const db = initDb(dir);
  t.after(() => { db.close(); fs.rmSync(dir, { recursive: true }); });
  const parties = partiesRepo(db);
  const projects = projectsRepo(db);
  const base = { name: 'Villa', status: 'planned' };

  projects.save(null, { ...base, budget: '1500.5', contract_value: '' });
  const [added] = projects.list();
  assert.strictEqual(added.budget, 1500.5);
  assert.strictEqual(added.contract_value, null);

  projects.save(added.id, { ...base, status: 'ongoing' });
  assert.strictEqual(projects.list()[0].status, 'ongoing');

  assert.throws(() => projects.save(null, { ...base, name: '' }), /Name is required/);
  assert.throws(() => projects.save(null, { ...base, status: 'x' }), /Status/);
  assert.throws(() => projects.save(null, { ...base, budget: '-1' }), /Budget/);
  assert.throws(() => projects.save(null, { ...base, start_date: '2026-02-01', end_date: '2026-01-01' }), /End date/);

  parties.save(null, { name: 'Ravi', type: 'vendor' });
  const partyId = String(parties.list()[0].id);
  projects.addParty(added.id, { party_id: partyId });
  assert.throws(() => projects.addParty(added.id, { party_id: partyId, role: '' }), /already/);
  projects.addParty(added.id, { party_id: partyId, role: 'mason', agreed_rate: '800' });
  assert.strictEqual(projects.parties(added.id).length, 2);
  assert.throws(() => parties.remove(Number(partyId)), /cannot be deleted/);

  for (const link of projects.parties(added.id)) projects.removeParty(link.id);
  assert.strictEqual(projects.parties(added.id).length, 0);
});
