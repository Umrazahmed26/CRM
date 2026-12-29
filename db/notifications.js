const MAX_ATTEMPTS = 5;
// The connection or login is at fault, not the message: stop the run and do not count an attempt.
const STOP_CODES = ['EAUTH', 'ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ETLS'];

// Queues one message per contact the party has. Call inside the transaction that creates the voucher.
function queue(db, entryId) {
  const entry = db.prepare(`
    SELECT v.id AS voucher_id, v.voucher_number, l.entry_type, l.amount, l.entry_date,
           p.id AS party_id, p.name, p.email, p.whatsapp_number
    FROM ledger_entries l
    JOIN parties p ON p.id = l.party_id
    JOIN vouchers v ON v.ledger_entry_id = l.id
    WHERE l.id = ?`).get(entryId);
  const amount = `Rs. ${entry.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  const what = entry.entry_type === 'credit' ? `We received ${amount} from you` : `We paid you ${amount}`;
  const body = `Dear ${entry.name},\n\n${what} on ${entry.entry_date}.\nVoucher number: ${entry.voucher_number}`;
  const insert = db.prepare(
    'INSERT INTO notifications_outbox (voucher_id, party_id, channel, recipient, message_body) VALUES (?, ?, ?, ?, ?)');
  for (const [channel, recipient] of [['email', entry.email], ['whatsapp', entry.whatsapp_number]]) {
    if (recipient) insert.run(entry.voucher_id, entry.party_id, channel, recipient, body);
  }
}

// Returns a function that sends every pending email. WhatsApp rows stay pending: there is no sender yet.
function emailWorker(db, { transport, from, vouchers }) {
  let busy = false; // a slow run must not overlap the next one and send twice

  const sent = db.prepare(`UPDATE notifications_outbox
    SET status = 'sent', sent_at = CURRENT_TIMESTAMP, last_attempt_at = CURRENT_TIMESTAMP, error_message = NULL
    WHERE id = ?`);
  const failed = db.prepare(`UPDATE notifications_outbox
    SET retry_count = retry_count + @count, last_attempt_at = CURRENT_TIMESTAMP, error_message = @error,
        status = CASE WHEN retry_count + @count >= ${MAX_ATTEMPTS} THEN 'failed' ELSE 'pending' END
    WHERE id = @id`);

  return async function run() {
    if (busy) return;
    busy = true;
    try {
      const rows = db.prepare(`
        SELECT o.id, o.recipient, o.message_body, v.ledger_entry_id, v.voucher_number
        FROM notifications_outbox o JOIN vouchers v ON v.id = o.voucher_id
        WHERE o.status = 'pending' AND o.channel = 'email' ORDER BY o.id`).all();
      for (const row of rows) {
        let error = null;
        try {
          await transport.sendMail({
            from,
            to: row.recipient,
            subject: `Voucher ${row.voucher_number}`,
            text: row.message_body,
            attachments: [{ filename: `${row.voucher_number}.pdf`, path: await vouchers.pdfFor(row.ledger_entry_id) }],
          });
        } catch (err) {
          error = err;
        }
        if (!db.open) return; // the app quit while this message was sending
        if (!error) {
          sent.run(row.id);
          continue;
        }
        const stop = STOP_CODES.includes(error.code);
        // A 4xx reply is temporary, so it is not counted either.
        const temporary = error.responseCode >= 400 && error.responseCode < 500;
        failed.run({ id: row.id, count: stop || temporary ? 0 : 1, error: error.message });
        console.warn(`Email ${row.id} not sent: ${error.message}`);
        if (stop) return;
      }
    } finally {
      busy = false;
    }
  };
}

module.exports = { queue, emailWorker };
