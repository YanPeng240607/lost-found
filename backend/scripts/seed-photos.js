// 读取前端 public 下已规整好的日常物品照片（4:3，1200×900，JPEG q90），编码入种子库。
// 运行中接收的用户文件不走这里，仍由上传中间件单独处理。
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const config = require('../src/config/app.config');

// backend/public -> 项目根目录 -> frontend/public
const FRONTEND_PUBLIC = path.resolve(config.publicDir, '../../frontend/public');

async function seedPhoto(index) {
  const name = 'item-' + String(index).padStart(2, '0') + '.jpg';
  const input = path.join(FRONTEND_PUBLIC, 'uploads', 'items', 'normalized', name);
  const bytes = await sharp(input).jpeg({ quality: 90 }).toBuffer();
  return { bytes, hash: crypto.createHash('sha256').update(bytes).digest('hex') };
}

module.exports = { seedPhoto };
