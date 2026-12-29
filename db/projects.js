const FIELDS = ['name', 'site_address', 'start_date', 'end_date', 'budget', 'contract_value', 'status'];
const STATUSES = ['planned', 'ongoing', 'completed', 'on_hold'];

const text = (value) => String(value ?? '').trim() || null;

function amount(value, label) {
  if (text(value) === null) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} must be a number, 0 or more.`);
  return number;
}

// Input comes from the renderer: keep only known columns and validate them.
function clean(input) {
  const project = Object.fromEntries(FIELDS.map((f) => [f, text(input?.[f])]));
  if (!project.name) throw new Error('Name is required.');
  if (!STATUSES.includes(project.status)) throw new Error('Status is not valid.');
  if (project.start_date && project.end_date && project.end_date < project.start_date) {
    throw new Error('End date cannot be before start date.');
  }
  project.budget = amount(project.budget, 'Budget');
  project.contract_value = amount(project.contract_value, 'Contract value');
  return project;
}

module.exports = (db) => ({
  list: () => db.prepare('SELECT * FROM projects ORDER BY name COLLATE NOCASE, id').all(),

  // Adds when id is empty, otherwise updates that project.
  save(id, input) {
    const project = clean(input);
    if (!id) {
      db.prepare(`INSERT INTO projects (${FIELDS}) VALUES (${FIELDS.map((f) => `@${f}`)})`).run(project);
      return;
    }
    const sets = FIELDS.map((f) => `${f} = @${f}`);
    const { changes } = db.prepare(`UPDATE projects SET ${sets} WHERE id = @id`).run({ ...project, id });
    if (!changes) throw new Error('This project no longer exists.');
  },

  parties: (projectId) => db.prepare(`
    SELECT pp.id, p.name, p.type, pp.role, pp.agreed_rate
    FROM project_parties pp JOIN parties p ON p.id = pp.party_id
    WHERE pp.project_id = ? ORDER BY p.name COLLATE NOCASE, pp.id`).all(projectId),

  addParty(projectId, input) {
    const partyId = Number(input?.party_id);
    if (!partyId) throw new Error('Choose a party.');
    const role = text(input.role);
    const rate = amount(input.agreed_rate, 'Agreed rate');
    // The table's UNIQUE constraint treats NULL roles as different, so check with IS.
    const linked = db.prepare('SELECT 1 FROM project_parties WHERE project_id = ? AND party_id = ? AND role IS ?')
      .get(projectId, partyId, role);
    if (linked) throw new Error('This party is already on the project with that role.');
    db.prepare('INSERT INTO project_parties (project_id, party_id, role, agreed_rate) VALUES (?, ?, ?, ?)')
      .run(projectId, partyId, role, rate);
  },

  removeParty: (linkId) => { db.prepare('DELETE FROM project_parties WHERE id = ?').run(linkId); },
});
