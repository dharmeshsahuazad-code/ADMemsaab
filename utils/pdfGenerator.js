const PDFDocument = require('pdfkit');

// Generate both KOT (compact) and full thermal invoice that prints well on 80mm (TVS RP 3230).
module.exports = function(invoice, writableStream){
  // invoice: { invoice_no, date, customer, items: [{name, qty, price}], subtotal, tax, total, store }
  const store = invoice.store || {};
  const pageWidth = 226; // ~80mm in points
  const doc = new PDFDocument({ size: [pageWidth, 800], margin: 8 });
  doc.pipe(writableStream);

  // Header - store details
  doc.fontSize(12).font('Helvetica-Bold').text(store.store_name || 'ADMemsaab.com', { align: 'center' });
  if (store.address) doc.fontSize(8).font('Helvetica').text(store.address, { align: 'center' });
  if (store.phone) doc.fontSize(8).font('Helvetica').text('Phone: ' + store.phone, { align: 'center' });
  doc.moveDown(0.2);
  doc.fontSize(9).font('Helvetica-Bold').text('Tax Invoice / KOT', { align: 'center' });
  doc.moveDown(0.4);

  // Invoice meta
  doc.fontSize(8).font('Helvetica').text('Invoice: ' + invoice.invoice_no);
  doc.text('Date: ' + new Date(invoice.date).toLocaleString());
  doc.text('Customer: ' + (invoice.customer || 'Walk-in'));
  doc.moveDown(0.4);
  doc.moveTo(8, doc.y).lineTo(pageWidth-8, doc.y).stroke();

  // Table header
  doc.moveDown(0.4);
  doc.fontSize(9).font('Helvetica-Bold');
  const startX = 8;
  doc.text('Item', startX, doc.y, { continued: true, width: 110 });
  doc.text('Qty', startX+112, doc.y, { continued: true, width: 30, align: 'center' });
  doc.text('Rate', startX+144, doc.y, { continued: true, width: 38, align: 'right' });
  doc.text('Amt', startX+184, doc.y, { width: 32, align: 'right' });
  doc.moveDown(0.2);
  doc.moveTo(8, doc.y).lineTo(pageWidth-8, doc.y).stroke();

  // Items
  doc.font('Helvetica').fontSize(9);
  invoice.items.forEach(function(it){
    var name = it.name;
    if(name.length > 25) name = name.slice(0,22) + '...';
    doc.text(name, startX, doc.y, { continued: true, width: 110 });
    doc.text(String(it.qty), startX+112, doc.y, { continued: true, width: 30, align: 'center' });
    doc.text(it.price.toFixed(2), startX+144, doc.y, { continued: true, width: 38, align: 'right' });
    var amt = (it.qty * it.price).toFixed(2);
    doc.text(amt, startX+184, doc.y, { width: 32, align: 'right' });
    doc.moveDown(0.2);
  });

  doc.moveTo(8, doc.y).lineTo(pageWidth-8, doc.y).stroke();
  doc.moveDown(0.4);

  // Totals
  doc.fontSize(9).font('Helvetica');
  doc.text('Subtotal', startX, doc.y, { continued: true });
  doc.text('₹' + (invoice.subtotal || 0).toFixed(2), { align: 'right' });
  doc.moveDown(0.2);
  doc.text('Tax', startX, doc.y, { continued: true });
  doc.text('₹' + (invoice.tax || 0).toFixed(2), { align: 'right' });
  doc.moveDown(0.2);
  doc.font('Helvetica-Bold').text('Total', startX, doc.y, { continued: true });
  doc.text('₹' + (invoice.total || 0).toFixed(2), { align: 'right' });

  doc.moveDown(0.6);
  doc.fontSize(8).font('Helvetica').text('Thank you for your purchase!', { align: 'center' });
  doc.moveDown(0.2);
  doc.fontSize(7).text('Powered by ADMemsaab.com', { align: 'center' });

  doc.end();
};
