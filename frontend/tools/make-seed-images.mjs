/**
 * 生成 mock 种子引用的演示图片（D2）。
 *
 * 背景：items.mock 的 coverImageUrl 指向 /uploads/items/*.png，但仓库里没有这些文件，
 * 大厅、详情、后台一律显示「暂无图片」，原型对照截图与 V01「图片展示」都拿不到证据。
 * 这里按同一批文件名生成占位图：浅色背景 + 物品轮廓 + 一道涂抹块，
 * 表达「已经处理过隐私的公开图」，不引入任何真实照片与个人信息。
 *
 * 用法：node tools/make-seed-images.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const OUT_DIR = path.resolve(import.meta.dirname, '../public/uploads/items')
const WIDTH = 800
const HEIGHT = 600

/* 文件名 → 色调（与物品类别气质对应，不写字、不画具体人脸） */
const FILES = [
  ['4_20261208190000.png', [206, 214, 198]],
  ['5_20261207211000.png', [200, 210, 222]],
  ['1_20261207103000.png', [214, 206, 198]],
  ['2_20261206121000.png', [212, 200, 186]],
  ['6_20261204153000.png', [198, 208, 216]],
  ['9_20261201161500.png', [204, 210, 204]],
  ['11_20261129103000.png', [216, 208, 196]],
  ['13_20261127210000.png', [196, 204, 214]],
]

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf) {
  let c = -1
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ -1) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

/** 画一张：渐变底 + 圆角矩形「物品」+ 斜向涂抹条 + 四周留白，像一次拍好的桌面照 */
function renderPng(tint) {
  const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT)
  const [tr, tg, tb] = tint
  const cx = WIDTH / 2
  const cy = HEIGHT / 2

  for (let y = 0; y < HEIGHT; y++) {
    const row = y * (WIDTH * 3 + 1)
    raw[row] = 0
    for (let x = 0; x < WIDTH; x++) {
      const p = row + 1 + x * 3
      // 底色：左上亮一点、右下暗一点的柔和渐变
      const shade = 1 - (x / WIDTH) * 0.06 - (y / HEIGHT) * 0.08
      let r = tr * shade
      let g = tg * shade
      let b = tb * shade

      // 物品主体：椭圆，比底色深一档
      const dx = (x - cx) / 260
      const dy = (y - cy) / 190
      if (dx * dx + dy * dy <= 1) {
        r -= 26
        g -= 24
        b -= 20
      }

      // 涂抹块：斜向长条，盖住左上到中段，表示「姓名学号已涂掉」
      if (x > 150 && x < 520 && Math.abs(y - (150 + (x - 150) * 0.55)) < 46) {
        r = 46
        g = 44
        b = 46
      }

      raw[p] = Math.max(0, Math.min(255, Math.round(r)))
      raw[p + 1] = Math.max(0, Math.min(255, Math.round(g)))
      raw[p + 2] = Math.max(0, Math.min(255, Math.round(b)))
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(WIDTH, 0)
  ihdr.writeUInt32BE(HEIGHT, 4)
  ihdr[8] = 8
  ihdr[9] = 2

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

fs.mkdirSync(OUT_DIR, { recursive: true })
for (const [name, tint] of FILES) {
  const file = path.join(OUT_DIR, name)
  fs.writeFileSync(file, renderPng(tint))
  console.log(`${name}  ${(fs.statSync(file).size / 1024).toFixed(0)}KB`)
}
console.log(`共 ${FILES.length} 张 → ${OUT_DIR}`)
