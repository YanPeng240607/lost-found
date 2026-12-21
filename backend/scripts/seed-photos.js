// 只读取项目内的合成示意图。运行中接收的用户文件不走 SVG 渲染。
const path = require('node:path');
const crypto = require('node:crypto');
const sharp = require('sharp');
const config = require('../src/config/app.config');

async function seedPhoto(index) {
  const name = 'item-' + String(index).padStart(2, '0') + '.svg';
  const bytes = await sharp(path.join(config.publicDir, 'placeholders', name)).jpeg({ quality: 90 }).toBuffer();
  return { bytes, hash: crypto.createHash('sha256').update(bytes).digest('hex') };
}

module.exports = { seedPhoto };
