const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');

const directory = __dirname;
const source = path.join(directory, 'tinkoff_chashback.csv');
const [header, ...lines] = fs.readFileSync(source, 'utf8')
  .replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/);
const columns = header.split(',');
const requiredColumns = [
  'client_id', 'cb_merch_before', 'cb_merch_last_3_month', 'cnt_activation',
];
assert.equal(columns.length, 42, 'Expected 42 CSV columns');
assert.equal(new Set(columns).size, columns.length, 'Duplicate column name');
assert.equal(columns[0], 'client_id', 'Expected client_id in the first column');
assert(requiredColumns.every((column) => columns.includes(column)), 'Required columns missing');

const db = new DatabaseSync(path.join(directory, 'cashback.sqlite'));
const quoted = (name) => '"' + name.replaceAll('"', '""') + '"';
let metrics;
try {
  db.exec('BEGIN');
  db.exec(`
    DROP VIEW IF EXISTS cashback_metrics;
    DROP VIEW IF EXISTS cashback_client_mart;
    DROP TABLE IF EXISTS cashback_raw;
    CREATE TABLE cashback_raw (
      client_id TEXT PRIMARY KEY NOT NULL,
      ${columns.slice(1).map((name) => quoted(name) + ' REAL NOT NULL').join(',\n')}
    ) STRICT;
  `);
  const insert = db.prepare(
    'INSERT INTO cashback_raw VALUES (' + columns.map(() => '?').join(', ') + ')',
  );
  for (const [index, line] of lines.entries()) {
    // The published file contains only unquoted numeric values.
    const fields = line.split(',');
    const rowNumber = index + 2;
    assert.equal(fields.length, columns.length, 'Wrong field count on CSV row ' + rowNumber);
    assert(fields.every((field) => field.trim() !== '' && !field.includes('"') &&
      Number.isFinite(Number(field))), 'Invalid numeric field on CSV row ' + rowNumber);
    insert.run(fields[0], ...fields.slice(1).map(Number));
  }
  db.exec(fs.readFileSync(path.join(directory, 'cashback.sql'), 'utf8'));
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM cashback_client_mart').get();
  assert.equal(count, lines.length, 'Mart row count differs from the CSV');
  metrics = db.prepare('SELECT * FROM cashback_metrics ORDER BY metric_id').all();
  assert.equal(metrics.length, 4, 'Expected four metrics');
  assert(metrics.every((metric) => metric.value !== null), 'A metric has no valid denominator');
  db.exec('COMMIT');
} finally {
  db.close();
}

const output = [Object.keys(metrics[0]).join(',')];
for (const metric of metrics) {
  output.push(Object.values(metric).join(','));
}
fs.writeFileSync(path.join(directory, 'cashback_metrics.csv'), output.join('\n') + '\n');
console.table(metrics);
