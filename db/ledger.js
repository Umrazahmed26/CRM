const vouchers = require('./vouchers');
const notifications = require('./notifications');

const MODES = ['cash', 'bank_transfer', 'cheque', 'upi', 'other'];

const text = (value) => String(value ?? '').trim() || null;

// Input comes from the renderer: keep only known columns and validate them.
function clean(input) {
  const entry = {
    entry_type: input?.entry_type,
    amount: Math.round(Number(input?.amount) * 100) / 100,
    party_id: Number(input?.party_id),
    project_id: Number(input?.project_id) || null,
    category: text(input?.category),
    payment_mode: text(input?.payment_mode),
    reference_no: text(input?.reference_no),
    notes: text(input?.notes),
    entry_date: text(input?.entry_date),
  };
  if (!['credit', 'debit'].includes(entry.entry_type)) throw new Error('Type must be credit or debit.');
  if (!Number.isFinite(entry.amount) || entry.amount <= 0) throw new Error('Amount must be more than 0.');
  if (!entry.party_id) throw new Error('Choose a party.');
  if (entry.payment_mode && !MODES.includes(entry.payment_mode)) throw new Error('Payment mode is not valid.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.entry_date)) throw new Error('Entry date is required.');
  return entry;
}

module.exports = (db) => {
  const insert = db.prepare(`
    INSERT INTO ledger_entries
      (entry_type, amount, party_id, project_id, category, payment_mode, reference_no, notes, entry_date)
    VALUES
      (@entry_type, @amount, @party_id, @project_id, @category, @payment_mode, @reference_no, @notes, @entry_date)`);

  // Balance = credits minus debits, in date order. All of the party's rows are
  // recalculated because a back-dated entry changes every later balance.
  const rebalance = db.prepare(`
    UPDATE ledger_entries SET running_balance = t.balance
    FROM (
      SELECT id, ROUND(SUM(CASE entry_type WHEN 'credit' THEN amount ELSE -amount END)
                       OVER (ORDER BY entry_date, id), 2) AS balance
      FROM ledger_entries WHERE party_id = ?
    ) AS t
    WHERE ledger_entries.id = t.id`);

  const add = db.transaction((entry) => {
    const { lastInsertRowid } = insert.run(entry);
    rebalance.run(entry.party_id);
    vouchers.create(db, lastInsertRowid);
    notifications.queue(db, lastInsertRowid);
    return lastInsertRowid;
  });

  return {
    add: (input) => add(clean(input)), // returns the new entry's id

    list: (filters) => db.prepare(`
      SELECT l.*, p.name AS party_name, pr.name AS project_name
      FROM ledger_entries l
      JOIN parties p ON p.id = l.party_id
      LEFT JOIN projects pr ON pr.id = l.project_id
      WHERE (@party_id IS NULL OR l.party_id = @party_id)
        AND (@project_id IS NULL OR l.project_id = @project_id)
      ORDER BY l.entry_date, l.id`).all({
      party_id: Number(filters?.party_id) || null,
      project_id: Number(filters?.project_id) || null,
    }),
  };
};
