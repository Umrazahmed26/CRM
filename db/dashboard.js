// Signs: credit = money received, debit = money paid.
const NET = "ROUND(TOTAL(CASE l.entry_type WHEN 'credit' THEN l.amount ELSE -l.amount END), 2)";

module.exports = (db) => {
  const cash = db.prepare(`SELECT ${NET} FROM ledger_entries l`).pluck();

  // A client owes the contract value of each project they are linked to (once per project,
  // whatever the number of roles). Every entry of the party counts, with or without a project.
  const clients = db.prepare(`
    SELECT p.name,
      ROUND(SUM(pr.contract_value), 2) AS agreed,
      COUNT(pr.id) - COUNT(pr.contract_value) AS missing,
      (SELECT ${NET} FROM ledger_entries l WHERE l.party_id = p.id) AS settled
    FROM parties p
    LEFT JOIN (SELECT DISTINCT project_id, party_id FROM project_parties) pp ON pp.party_id = p.id
    LEFT JOIN projects pr ON pr.id = pp.project_id
    WHERE p.type = 'client'
    GROUP BY p.id ORDER BY p.name COLLATE NOCASE, p.id`);

  // shortcut: agreed_rate is read as the total agreed amount for that link, because vendor bills
  // are not recorded yet. Use bills here once they are.
  const vendors = db.prepare(`
    SELECT p.name,
      ROUND(SUM(pp.agreed_rate), 2) AS agreed,
      COUNT(pp.id) - COUNT(pp.agreed_rate) AS missing,
      (SELECT 0 - ${NET} FROM ledger_entries l WHERE l.party_id = p.id) AS settled
    FROM parties p
    LEFT JOIN project_parties pp ON pp.party_id = p.id
    WHERE p.type = 'vendor'
    GROUP BY p.id ORDER BY p.name COLLATE NOCASE, p.id`);

  // The last row (name NULL) holds entries with no project, so the rows add up to the cash total.
  const projects = db.prepare(`
    SELECT pr.name,
      ROUND(TOTAL(CASE WHEN l.entry_type = 'credit' THEN l.amount END), 2) AS received,
      ROUND(TOTAL(CASE WHEN l.entry_type = 'debit' THEN l.amount END), 2) AS paid,
      ${NET} AS net
    FROM (SELECT id, name FROM projects UNION ALL SELECT NULL, NULL) pr
    LEFT JOIN ledger_entries l ON l.project_id IS pr.id
    GROUP BY pr.id ORDER BY pr.id IS NULL, pr.name COLLATE NOCASE, pr.id`);

  // Outstanding is unknown (null), not 0, when an agreed amount is absent.
  const dues = (rows) => rows.map(({ missing, ...row }) => ({
    ...row,
    outstanding: row.agreed === null || missing ? null : Math.round((row.agreed - row.settled) * 100) / 100,
  }));

  return {
    summary: () => ({
      cash: cash.get(),
      clients: dues(clients.all()),
      vendors: dues(vendors.all()),
      projects: projects.all(),
    }),
  };
};
