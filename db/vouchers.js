const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const PDFDocument = require('pdfkit');

const KINDS = {
  credit: { prefix: 'RV', counter: 'last_receipt_no', title: 'Receipt Voucher', partyLabel: 'Received from' },
  debit: { prefix: 'PV', counter: 'last_payment_no', title: 'Payment Voucher', partyLabel: 'Paid to' },
};

const details = (db, entryId) => db.prepare(`
  SELECT l.entry_type, l.amount, l.entry_date, l.payment_mode, p.name AS party_name,
         pr.name AS project_name, v.voucher_number, v.pdf_path
  FROM ledger_entries l
  JOIN parties p ON p.id = l.party_id
  LEFT JOIN projects pr ON pr.id = l.project_id
  LEFT JOIN vouchers v ON v.ledger_entry_id = l.id
  WHERE l.id = ?`).get(entryId);

// Gives the entry its voucher number. Call inside a transaction so a number is never used up or repeated.
function create(db, entryId) {
  const entry = details(db, entryId);
  if (!entry) throw new Error('This ledger entry no longer exists.');
  if (entry.voucher_number) return;
  const { prefix, counter } = KINDS[entry.entry_type];
  // One running sequence per voucher type; it does not restart each year.
  const next = db.prepare('UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = ? RETURNING CAST(value AS INTEGER)')
    .pluck().get(counter);
  const number = `${prefix}-${entry.entry_date.slice(0, 4)}-${String(next).padStart(4, '0')}`;
  db.prepare('INSERT INTO vouchers (ledger_entry_id, voucher_number) VALUES (?, ?)').run(entryId, number);
}

// shortcut: the built-in PDF fonts only cover Latin text; embed a TTF font if names use Hindi, Urdu etc.
async function writePdf(entry, file) {
  const { title, partyLabel } = KINDS[entry.entry_type];
  const doc = new PDFDocument({ size: 'A5', margin: 40 });
  // Write to a temporary name first, so a half-written PDF is never taken for a finished one.
  const temp = `${file}.${randomUUID()}.tmp`;
  const written = pipeline(doc, fs.createWriteStream(temp));
  doc.font('Helvetica-Bold').fontSize(18).text(title, { align: 'center' }).moveDown(1.5).fontSize(11);
  for (const [label, value] of [
    ['Voucher number', entry.voucher_number],
    ['Date', entry.entry_date],
    [partyLabel, entry.party_name],
    ['Amount', `Rs. ${entry.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`],
    ['Project', entry.project_name ?? '-'],
    ['Payment mode', entry.payment_mode?.replace('_', ' ') ?? '-'],
  ]) {
    doc.font('Helvetica-Bold').text(`${label}: `, { continued: true }).font('Helvetica').text(value).moveDown(0.5);
  }
  doc.moveDown(3).text('Signature: ______________________', { align: 'right' });
  doc.end();
  await written;
  fs.renameSync(temp, file);
}

module.exports = (db, dir) => ({
  // Returns the entry's voucher PDF, making the voucher or the file first if either is missing.
  async pdfFor(entryId) {
    db.transaction(create)(db, entryId);
    const entry = details(db, entryId);
    if (entry.pdf_path && fs.existsSync(entry.pdf_path)) return entry.pdf_path;
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${entry.voucher_number}.pdf`);
    await writePdf(entry, file);
    db.prepare('UPDATE vouchers SET pdf_path = ? WHERE ledger_entry_id = ?').run(file, entryId);
    return file;
  },
});
module.exports.create = create;
