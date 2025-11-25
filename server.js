
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Database = require('sqlite3').verbose();

const app = express();
app.use(cors());
app.use(bodyParser.json());

const UPLOAD_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, Date.now() + '_' + file.originalname)
});
const upload = multer({ storage });

// DB
const DB_FILE = path.join(__dirname, 'db.sqlite');
const db = new Database.Database(DB_FILE);
// Initialize schema if needed
const schemaPath = path.join(__dirname, 'db', 'schema.sql');
if (fs.existsSync(schemaPath)) {
  const schema = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);
}

// Serve uploaded logos
app.use('/uploads', express.static(UPLOAD_DIR));

// Settings route
app.get('/api/settings', (req, res) => {
  db.get('SELECT * FROM settings LIMIT 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(row);
  });
});

app.post('/api/settings', upload.single('logo'), (req, res) => {
  const { store_name, tax_percent, address, phone } = req.body;
  const logo_path = req.file ? `/uploads/${req.file.filename}` : null;
  db.get('SELECT id FROM settings LIMIT 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (row) {
      const updates = [];
      const params = [];
      if (store_name) { updates.push('store_name = ?'); params.push(store_name); }
      if (tax_percent) { updates.push('tax_percent = ?'); params.push(Number(tax_percent)); }
      if (address) { updates.push('address = ?'); params.push(address); }
      if (phone) { updates.push('phone = ?'); params.push(phone); }
      if (logo_path) { updates.push('logo_path = ?'); params.push(logo_path); }
      if (updates.length === 0) return res.json({ ok: true });
      db.run(`UPDATE settings SET ${updates.join(', ')} WHERE id = ?`, [...params, row.id], (uerr) => {
        if (uerr) return res.status(500).json({ error: uerr.message });
        db.get('SELECT * FROM settings LIMIT 1', (e, r) => res.json(r));
      });
    } else {
      db.run('INSERT INTO settings (store_name, logo_path, tax_percent, address, phone) VALUES (?, ?, ?, ?, ?)', [store_name || 'ADMemsaab.com', logo_path, tax_percent || 12.0, address || '', phone || ''], function(err){
        if (err) return res.status(500).json({ error: err.message });
        db.get('SELECT * FROM settings LIMIT 1', (e, r) => res.json(r));
      });
    }
  });
});

// Products
app.get('/api/products', (req, res) => {
  const q = req.query.q || '';
  db.all('SELECT * FROM products WHERE name LIKE ? OR sku LIKE ? OR barcode LIKE ? ORDER BY name LIMIT 500', [`%${q}%`,`%${q}%`,`%${q}%`], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/products', (req, res) => {
  const { name, sku, barcode, price, stock } = req.body;
  db.run('INSERT INTO products (name, sku, barcode, price, stock) VALUES (?, ?, ?, ?, ?)', [name, sku, barcode, price, stock || 0], function(err){
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT * FROM products WHERE id = ?', [this.lastID], (e, row) => res.json(row));
  });
});

app.put('/api/products/:id', (req, res) => {
  const id = req.params.id;
  const { name, sku, barcode, price, stock } = req.body;
  db.run('UPDATE products SET name=?, sku=?, barcode=?, price=?, stock=? WHERE id=?', [name, sku, barcode, price, stock, id], function(err){
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT * FROM products WHERE id = ?', [id], (e, row) => res.json(row));
  });
});

// Sales / Checkout
app.post('/api/checkout', (req, res) => {
  const { customer, items, taxPercent, paymentMode } = req.body;
  if (!items || !Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'No items' });

  const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
  const tax = subtotal * (Number(taxPercent || 0) / 100);
  const total = subtotal + tax;
  const invoice_no = `INV-${Date.now()}`;
  const date = new Date().toISOString();

  db.serialize(() => {
    db.run('BEGIN TRANSACTION');
    db.run('INSERT INTO sales (invoice_no, date, customer, subtotal, tax, total, payment_mode) VALUES (?, ?, ?, ?, ?, ?, ?)', [invoice_no, date, customer || 'Walk-in', subtotal, tax, total, paymentMode || 'CASH'], function(err){
      if (err) { db.run('ROLLBACK'); return res.status(500).json({ error: err.message }); }
      const saleId = this.lastID;
      const insertItem = db.prepare('INSERT INTO sale_items (sale_id, product_id, qty, price) VALUES (?, ?, ?, ?)');
      const updateStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?');
      for (const it of items){
        insertItem.run([saleId, it.id, it.qty, it.price]);
        updateStock.run([it.qty, it.id]);
      }
      insertItem.finalize();
      updateStock.finalize();
      db.run('COMMIT', (cErr)=>{
        if (cErr) return res.status(500).json({ error: cErr.message });
        // return invoice details
        db.get('SELECT * FROM sales WHERE id = ?', [saleId], (e, saleRow) => {
          db.all('SELECT si.*, p.name FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?', [saleId], (ie, itemsRows) => {
            saleRow.items = itemsRows;
            res.json({ sale: saleRow });
          });
        });
      });
    });
  });
});

app.get('/api/sales', (req, res) => {
  db.all('SELECT * FROM sales ORDER BY id DESC LIMIT 500', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.get('/api/sales/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM sales WHERE id = ?', [id], (err, saleRow) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!saleRow) return res.status(404).json({ error: 'Not found' });
    db.all('SELECT si.*, p.name FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?', [id], (ie, itemsRows) => {
      saleRow.items = itemsRows;
      res.json(saleRow);
    });
  });
});

// PDF endpoints (KOT + Invoice)
const pdfGen = require('./utils/pdfGenerator');
app.get('/api/sales/:id/pdf', (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM sales WHERE id = ?', [id], (err, saleRow) => {
    if (err || !saleRow) return res.status(404).json({ error: 'Not found' });
    db.all('SELECT si.*, p.name FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = ?', [id], (ie, itemsRows) => {
      const invoice = Object.assign({}, saleRow, { items: itemsRows });
      // fetch settings for header info
      db.get('SELECT * FROM settings LIMIT 1', (sErr, settingsRow) => {
        if (!settingsRow) settingsRow = { store_name: 'ADMemsaab.com', logo_path: null, address: '', phone: '' };
        invoice.store = settingsRow;
        res.setHeader('Content-Type', 'application/pdf');
        pdfGen(invoice, res);
      });
    });
  });
});

// Start server
const PORT = process.env.PORT || 4000;
app.listen(PORT, ()=> console.log('Backend running on', PORT));
