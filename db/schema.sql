-- ===== PARTIES (clients & vendors unified) =====
CREATE TABLE IF NOT EXISTS parties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK(type IN ('client','vendor','other')),
    category TEXT,
    phone TEXT,
    whatsapp_number TEXT,
    email TEXT,
    gstin TEXT,
    address TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== PROJECTS =====
CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    site_address TEXT,
    start_date DATE,
    end_date DATE,
    budget REAL,
    contract_value REAL,
    status TEXT CHECK(status IN ('planned','ongoing','completed','on_hold')) DEFAULT 'planned',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== PROJECT <-> PARTY LINK (many-to-many) =====
CREATE TABLE IF NOT EXISTS project_parties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    party_id INTEGER NOT NULL REFERENCES parties(id),
    role TEXT,
    agreed_rate REAL,
    UNIQUE(project_id, party_id, role)
);

-- ===== LEDGER ENTRIES (single source of truth) =====
CREATE TABLE IF NOT EXISTS ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_type TEXT NOT NULL CHECK(entry_type IN ('credit','debit')),
    amount REAL NOT NULL CHECK(amount > 0),
    party_id INTEGER NOT NULL REFERENCES parties(id),
    project_id INTEGER REFERENCES projects(id),
    category TEXT,
    payment_mode TEXT CHECK(payment_mode IN ('cash','bank_transfer','cheque','upi','other')),
    reference_no TEXT,
    running_balance REAL,
    notes TEXT,
    attachment_path TEXT,
    entry_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_entries(party_id);
CREATE INDEX IF NOT EXISTS idx_ledger_project ON ledger_entries(project_id);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON ledger_entries(entry_date);

-- ===== VOUCHERS (auto-generated receipt/payment slip per ledger entry) =====
CREATE TABLE IF NOT EXISTS vouchers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ledger_entry_id INTEGER NOT NULL UNIQUE REFERENCES ledger_entries(id),
    voucher_number TEXT NOT NULL UNIQUE,
    pdf_path TEXT,
    generated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== NOTIFICATIONS OUTBOX (queue for email/SMS/WhatsApp) =====
CREATE TABLE IF NOT EXISTS notifications_outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    voucher_id INTEGER NOT NULL REFERENCES vouchers(id),
    party_id INTEGER NOT NULL REFERENCES parties(id),
    channel TEXT NOT NULL CHECK(channel IN ('email','sms','whatsapp')),
    recipient TEXT NOT NULL,
    message_body TEXT,
    status TEXT NOT NULL CHECK(status IN ('pending','sent','failed')) DEFAULT 'pending',
    retry_count INTEGER DEFAULT 0,
    last_attempt_at DATETIME,
    sent_at DATETIME,
    error_message TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_outbox_status ON notifications_outbox(status);

-- ===== MATERIALS (optional inventory tracking) =====
CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER REFERENCES projects(id),
    vendor_id INTEGER REFERENCES parties(id),
    ledger_entry_id INTEGER REFERENCES ledger_entries(id),
    item_name TEXT NOT NULL,
    quantity REAL,
    unit TEXT,
    rate REAL,
    total_amount REAL,
    purchase_date DATE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== USERS =====
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT CHECK(role IN ('owner','accountant','staff')) DEFAULT 'staff',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ===== SETTINGS (voucher counters, SMTP config, etc.) =====
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
);

INSERT OR IGNORE INTO settings (key, value) VALUES ('last_receipt_no', '0');
INSERT OR IGNORE INTO settings (key, value) VALUES ('last_payment_no', '0');