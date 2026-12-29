const FIELDS = ['name', 'type', 'category', 'phone', 'whatsapp_number', 'email', 'gstin', 'address', 'notes'];
const TYPES = ['client', 'vendor', 'other'];

// Input comes from the renderer: keep only known columns, trim, store blanks as NULL.
function clean(input) {
  const party = Object.fromEntries(FIELDS.map((f) => [f, String(input?.[f] ?? '').trim() || null]));
  if (!party.name) throw new Error('Name is required.');
  if (!TYPES.includes(party.type)) throw new Error('Type must be client, vendor or other.');
  return party;
}

module.exports = (db) => ({
  list: () => db.prepare('SELECT * FROM parties ORDER BY name COLLATE NOCASE, id').all(),

  // Adds when id is empty, otherwise updates that party.
  save(id, input) {
    const party = clean(input);
    if (!id) {
      db.prepare(`INSERT INTO parties (${FIELDS}) VALUES (${FIELDS.map((f) => `@${f}`)})`).run(party);
      return;
    }
    const sets = FIELDS.map((f) => `${f} = @${f}`);
    const { changes } = db.prepare(`UPDATE parties SET ${sets} WHERE id = @id`).run({ ...party, id });
    if (!changes) throw new Error('This party no longer exists.');
  },

  remove(id) {
    try {
      db.prepare('DELETE FROM parties WHERE id = ?').run(id);
    } catch (err) {
      if (err.code !== 'SQLITE_CONSTRAINT_FOREIGNKEY') throw err;
      throw new Error('This party is used in a project, ledger entry or other record, so it cannot be deleted.');
    }
  },
});
