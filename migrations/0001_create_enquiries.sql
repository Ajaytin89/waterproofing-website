CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    service TEXT NOT NULL,
    location TEXT NOT NULL,
    message TEXT,
    status TEXT NOT NULL DEFAULT 'New',
    quotation_amount REAL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_enquiries_status
ON enquiries(status);

CREATE INDEX IF NOT EXISTS idx_enquiries_created
ON enquiries(created_at);
