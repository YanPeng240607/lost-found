const { one, all, run, writer } = require('../utils/sql');
const { PUBLIC_STATES } = require('../constants/status');
const { OTHER_LOCATION } = require('../utils/locations');

const { insert, update } = writer('items', `publisherId title category pickupPlace locationCode pickupDate description
  hiddenFeature itemStatus maskConfirmed sendBackReason sentBackHash closeReason publisherDeclaredReturned
  custodyConfirmed submittedAt createdAt updatedAt`);

const cover = `(SELECT path FROM item_images img WHERE img.item_id = i.id AND img.position = 0) AS cover_image_url`;
const disputed = `EXISTS (SELECT 1 FROM handovers h WHERE h.item_id=i.id
  AND h.voided_at IS NULL AND h.disputed_at IS NOT NULL) AS handover_disputed`;
const mapSummary = `i.id,i.title,i.category,i.pickup_place,i.location_code,i.pickup_date,i.item_status,${cover}`;
const summary = `${mapSummary},i.description,i.created_at`;

function imagePaths(itemId) {
  return all('SELECT path FROM item_images WHERE item_id = ? AND position IS NOT NULL ORDER BY position', itemId)
    .map((image) => image.path);
}

function findById(id) {
  const item = one(`SELECT i.*, u.display_name AS publisher_name, ${cover}
    FROM items i JOIN users u ON u.id = i.publisher_id WHERE i.id = ?`, id);
  if (item) item.images = imagePaths(id);
  return item;
}

function listFilters({ statuses, category, keyword, locationCode, pickupDateFrom, pickupDateTo }) {
  const where = [];
  const args = [];
  const add = (clause, ...values) => { where.push(clause); args.push(...values); };
  if (statuses?.length) add(`i.item_status IN (${statuses.map(() => '?')})`, ...statuses);
  if (category) add('i.category = ?', category);
  if (locationCode) {
    add(locationCode === OTHER_LOCATION ? '(i.location_code = ? OR i.location_code IS NULL)' : 'i.location_code = ?',
      locationCode);
  }
  if (pickupDateFrom) add('i.pickup_date >= ?', pickupDateFrom);
  if (pickupDateTo) add('i.pickup_date <= ?', pickupDateTo);
  if (keyword) {
    add(`instr(lower(i.title || ' ' || i.category || ' ' || i.pickup_place || ' ' || i.description), lower(?)) > 0`, keyword);
  }
  return { where, args };
}

// 大厅和地图共用检索条件，查询和响应都只使用公开字段。
function list({ scope, publisherId, statuses, ...filters }, { limit, offset }) {
  if (scope === 'hall') statuses = statuses?.length ? statuses : PUBLIC_STATES;
  const { where, args } = listFilters({ statuses, ...filters });
  let projection = summary;
  if (scope === 'mine') {
    where.push('i.publisher_id = ?');
    args.push(publisherId);
    projection += `, i.send_back_reason, ${disputed},
      (SELECT id FROM handovers h WHERE h.item_id = i.id AND h.voided_at IS NULL) AS handover_id`;
  } else if (scope === 'admin') {
    where.push(`EXISTS (SELECT 1 FROM item_images m WHERE m.item_id = i.id AND m.position = 0)`);
    projection = `i.*, ${cover}, ${disputed}, (SELECT display_name FROM users WHERE id=i.publisher_id) AS publisher_name`;
  } else if (scope !== 'hall') {
    throw new Error('未指定列表范围');
  }
  const clause = 'FROM items i WHERE ' + where.join(' AND ');
  const order = scope === 'admin' && statuses?.[0] === 'PENDING_AUDIT' ? 'ASC' : 'DESC';
  const list = all(`SELECT ${projection} ${clause} ORDER BY i.created_at ${order}, i.id ${order} LIMIT ? OFFSET ?`,
    ...args, limit, offset);
  if (scope === 'admin' && list.length) {
    const images = all(`SELECT item_id,path FROM item_images WHERE position IS NOT NULL
      AND item_id IN (${list.map(() => '?')}) ORDER BY position`, ...list.map((item) => item.id));
    for (const item of list) item.images = images.filter((img) => img.itemId === item.id).map((img) => img.path);
  }
  return { list, total: one('SELECT count(*) AS n ' + clause, ...args).n };
}

function listMapItems(filters) {
  const { where, args } = listFilters({ ...filters, statuses: ['AVAILABLE'] });
  return all(`SELECT ${mapSummary} FROM items i WHERE ${where.join(' AND ')}
    ORDER BY i.created_at DESC, i.id DESC`, ...args);
}

function recentDuplicate(userId, fields, cutoff) {
  return one(`SELECT id FROM items WHERE publisher_id=? AND title=? AND category=? AND pickup_place=?
    AND location_code=? AND pickup_date=? AND description=? AND hidden_feature=? AND item_status='PENDING_AUDIT'
    AND created_at>=? ORDER BY id DESC LIMIT 1`, userId, fields.title, fields.category, fields.pickupPlace,
    fields.locationCode, fields.pickupDate, fields.description, fields.hiddenFeature, cutoff);
}

function stageImage(itemId, image, limit) {
  const existing = one('SELECT path FROM item_images WHERE item_id=? AND content_hash=?', itemId, image.hash);
  if (existing) return existing.path;
  run(`INSERT INTO item_images(item_id,path,content_hash,image,created_at) VALUES(?,?,?,?,?)`,
    itemId, image.path, image.hash, image.bytes, image.createdAt);
  // 上传中途重试只保留最近一组未回填的图，已选用的图不会提前丢失。
  run(`DELETE FROM item_images WHERE id IN
      (SELECT id FROM item_images WHERE item_id=? AND position IS NULL ORDER BY id DESC LIMIT -1 OFFSET ?)`,
    itemId, limit);
  return image.path;
}

function applyImages(itemId, paths) {
  run('UPDATE item_images SET position=NULL WHERE item_id=?', itemId);
  for (const [index, path] of paths.entries()) {
    const changed = run('UPDATE item_images SET position=? WHERE item_id=? AND path=?', index, itemId, path);
    if (!changed.changes) return false;
  }
  run('DELETE FROM item_images WHERE item_id=? AND position IS NULL', itemId);
  return true;
}

function readImage(path) {
  return one(`SELECT m.image,m.position,i.id AS item_id,i.item_status,i.publisher_id
    FROM item_images m JOIN items i ON i.id=m.item_id WHERE m.path=?`, path);
}

module.exports = { insert, update, findById, list, listMapItems, recentDuplicate, stageImage, applyImages, readImage };
