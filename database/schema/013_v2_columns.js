const { inferLocation } = require('../../backend/src/utils/locations');

function addColumn(db, table, column, definition) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(({ name }) => name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

module.exports = function migrateV2Columns(db) {
  addColumn(db, 'items', 'location_code', 'TEXT');
  addColumn(db, 'appointments', 'pre_reminded_at', 'TEXT');
  addColumn(db, 'notifications', 'appointment_id', 'INTEGER REFERENCES appointments(id)');
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_items_location_status ON items(location_code, item_status);
    CREATE INDEX IF NOT EXISTS idx_appointments_pre_reminder ON appointments(start_at)
      WHERE appointment_status = 'CONFIRMED' AND pre_reminded_at IS NULL;
  `);
  const update = db.prepare('UPDATE items SET location_code=? WHERE id=? AND location_code IS NULL');
  for (const item of db.prepare('SELECT id, pickup_place FROM items WHERE location_code IS NULL').all()) {
    update.run(inferLocation(item.pickup_place), item.id);
  }
};
