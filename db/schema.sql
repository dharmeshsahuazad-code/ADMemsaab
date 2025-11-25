PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  store_name TEXT DEFAULT 'ADMemsaab.com',
  logo_path TEXT DEFAULT NULL,
  tax_percent REAL DEFAULT 12.0,
  address TEXT DEFAULT '',
  phone TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  sku TEXT,
  barcode TEXT UNIQUE,
  price REAL NOT NULL,
  stock INTEGER DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no TEXT UNIQUE,
  date TEXT,
  customer TEXT,
  subtotal REAL,
  tax REAL,
  total REAL,
  payment_mode TEXT
);

CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER,
  product_id INTEGER,
  qty INTEGER,
  price REAL,
  FOREIGN KEY (sale_id) REFERENCES sales(id),
  FOREIGN KEY (product_id) REFERENCES products(id)
);

INSERT INTO settings (store_name, tax_percent) SELECT 'ADMemsaab.com', 12.0 WHERE NOT EXISTS(SELECT 1 FROM settings);
