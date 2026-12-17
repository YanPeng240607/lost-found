const multer = require('multer');
const sharp = require('sharp');
const crypto = require('node:crypto');
const config = require('../config/app.config');
const { valid } = require('../utils/validate');
const { nowIso } = require('../utils/time');

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.UPLOAD_MAX_MB * 1024 * 1024, files: 1, fields: 5, fieldSize: 200 }
}).single('file');

// 只接收画布导出的静态位图，校验实际格式、像素上限，再编码去掉 EXIF 等元数据。
// 不能凭字节识别是否遮住了姓名或电话，仍需勾选和人工审核。
async function normalizedImage(itemId, file) {
  valid(file?.buffer?.length, '请选择已处理的照片');
  valid(!/(?:^|[-_. ])(?:original|raw|原图)(?:[-_. ]|$)/i.test(file.originalname), '不能上传原图');
  let bytes;
  try {
    const input = sharp(file.buffer, { limitInputPixels: config.MASK_EXPORT_MAX_EDGE ** 2, failOn: 'error' });
    const info = await input.metadata();
    if (!['jpeg', 'png', 'webp'].includes(info.format) || file.mimetype !== 'image/' + info.format ||
        info.pages > 1 || Math.max(info.width, info.height) > config.MASK_EXPORT_MAX_EDGE) {
      throw new Error('invalid image');
    }
    bytes = await input.rotate().flatten({ background: '#fff' }).jpeg({ quality: 90 }).toBuffer();
  } catch {
    valid(false, '需要有效的 JPG、PNG 或 WebP 处理图，请重新涂抹后提交');
  }
  return {
    path: `/uploads/items/${itemId}_${crypto.randomUUID()}.jpg`, bytes,
    hash: crypto.createHash('sha256').update(bytes).digest('hex'), createdAt: nowIso()
  };
}
module.exports = { imageUpload, normalizedImage };
