<!--
  照片涂抹画布（需求 §5.1.4，05-security-privacy §3）

  硬性口径：
  · 只在画布上做实心涂抹，不提供马赛克与轻度模糊，不做人脸/文字识别；
  · 原图用 ObjectURL 留在内存，不发起任何网络请求，组件卸载即 revoke；
  · 导出为处理后 JPEG，canvas 导出不保留 EXIF；
  · 未勾选确认语不得产出文件（06-copy-and-config §1）。
  画笔粗细按 CSS 显示像素解释，落笔时换算成画布线宽，缩放窗口不改变已画笔画。
-->
<template>
  <section class="mask" data-mask-editor>
    <header class="mask__head">
      <h2 class="mask__title">{{ MESSAGES.MASK_TITLE }}</h2>
      <p class="mask__desc">{{ MESSAGES.MASK_DESC }}</p>
    </header>

    <div class="mask__stage">
      <canvas
        ref="canvasRef"
        class="mask__canvas"
        :class="{ 'mask__canvas--locked': mode === 'preview' }"
        :aria-label="MESSAGES.MASK_IMAGE_ALT"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
      <p v-if="!imageReady" class="mask__loading">
        {{ loadError ? MESSAGES.MASK_LOAD_FAILED : MESSAGES.MASK_LOADING }}
      </p>
    </div>

    <div v-if="imageReady && mode === 'edit'" class="mask__tools">
      <label class="mask__brush">
        <span class="mask__brush-label">{{ MESSAGES.MASK_BRUSH_LABEL }}</span>
        <input
          v-model.number="brushSize"
          class="mask__brush-input"
          type="range"
          :min="MASK_BRUSH_MIN"
          :max="MASK_BRUSH_MAX"
          step="1"
          :disabled="disabled"
        />
        <output class="mask__brush-value">{{ brushSize }}</output>
      </label>

      <div class="mask__actions">
        <button type="button" class="mask__button" :disabled="!canUndo || disabled" @click="undo">
          {{ MESSAGES.MASK_UNDO }}
        </button>
        <button type="button" class="mask__button" :disabled="!hasStroke || disabled" @click="reset">
          {{ MESSAGES.MASK_RESET }}
        </button>
        <button type="button" class="mask__button" :disabled="disabled" @click="enterPreview">
          {{ MESSAGES.MASK_PREVIEW }}
        </button>
      </div>
    </div>

    <div v-else-if="imageReady" class="mask__preview-bar">
      <p class="mask__preview-tip">{{ MESSAGES.MASK_PREVIEW_TIP }}</p>
      <button type="button" class="mask__button" @click="exitPreview">
        {{ MESSAGES.MASK_BACK_TO_EDIT }}
      </button>
    </div>

    <footer v-if="imageReady" class="mask__foot">
      <label v-if="showConfirm" class="mask__confirm">
        <input
          type="checkbox"
          class="mask__confirm-box"
          :checked="confirmed"
          :disabled="disabled"
          @change="onConfirmChange"
        />
        <span>{{ MESSAGES.PHOTO_MASK_CONFIRM }}</span>
      </label>
      <p v-else class="mask__confirm-hint">{{ MESSAGES.MASK_DONE_NO_CONFIRM_HINT }}</p>

      <button
        type="button"
        class="mask__submit"
        :disabled="disabled || exporting"
        @click="finish"
      >
        {{ exporting ? MESSAGES.MASK_EXPORTING : MESSAGES.MASK_DONE }}
      </button>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import {
  MASK_BRUSH_COLOR,
  MASK_BRUSH_MAX,
  MASK_BRUSH_MIN,
  MASK_CANVAS_BG_COLOR,
  MASK_EXPORT_MAX_EDGE,
  MASK_EXPORT_QUALITY,
  MASK_HISTORY_LIMIT,
  UPLOAD_MAX_MB,
} from '@/constants/config'
import { MESSAGES, formatMaskConfirmRequired } from '@/constants/messages'
import type { MaskedPhoto } from '@/api/types'
import { toast } from '@/utils/toast'

interface Point {
  x: number
  y: number
}

/** width 存画布坐标下的线宽，缩放窗口后重绘不变形 */
interface Stroke {
  width: number
  points: Point[]
}

/** 相邻采样点小于 1 画布像素就丢弃，避免抖动堆出上千个点 */
const MIN_POINT_DISTANCE = 1
/** 初始画笔取范围下限的 2 倍，落在 MASK_BRUSH_MIN~MAX 之间 */
const DEFAULT_BRUSH_SIZE = MASK_BRUSH_MIN * 2

const props = withDefaults(
  defineProps<{
    file: File
    confirmed?: boolean
    disabled?: boolean
    /**
     * 是否在组件内渲染涂抹确认勾选项（默认渲染）。
     * 多图流程由发布表单统一勾选一次，此时传 false，组件只负责涂抹与导出。
     */
    showConfirm?: boolean
    /** 处理后文件大小上限，默认取 UPLOAD_MAX_MB */
    maxBytes?: number
  }>(),
  {
    confirmed: false,
    disabled: false,
    showConfirm: true,
    maxBytes: UPLOAD_MAX_MB * 1024 * 1024,
  },
)

const emit = defineEmits<{
  'update:confirmed': [value: boolean]
  masked: [photo: MaskedPhoto]
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const imageReady = ref(false)
const loadError = ref(false)
const mode = ref<'edit' | 'preview'>('edit')
const brushSize = ref(DEFAULT_BRUSH_SIZE)
const exporting = ref(false)

/** 已完成的笔画；路径式存储，撤销不必存位图快照 */
const strokes = shallowRef<Stroke[]>([])
/** 每次操作前的笔画快照，撤销即回滚到上一项 */
const history = shallowRef<Stroke[][]>([])

const hasStroke = computed(() => strokes.value.length > 0)
const canUndo = computed(() => history.value.length > 0)

let objectUrl = ''
let sourceImage: HTMLImageElement | null = null
let activePointerId: number | null = null
let activeStroke: Stroke | null = null

function releaseImage(): void {
  if (objectUrl) URL.revokeObjectURL(objectUrl)
  objectUrl = ''
  sourceImage = null
}

async function loadFile(file: File): Promise<void> {
  releaseImage()
  strokes.value = []
  history.value = []
  mode.value = 'edit'
  imageReady.value = false
  loadError.value = false

  if (!file.type.startsWith('image/')) {
    loadError.value = true
    toast.error(MESSAGES.MASK_UNSUPPORTED_TYPE)
    return
  }

  const url = URL.createObjectURL(file)
  objectUrl = url

  const image = new Image()
  image.decoding = 'async'
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('image decode failed'))
      image.src = url
    })
  } catch {
    loadError.value = true
    toast.error(MESSAGES.MASK_LOAD_FAILED)
    return
  }

  sourceImage = image
  setupCanvas(image)
  imageReady.value = true
  // 换图必须重新确认，避免沿用上一张的勾选
  emit('update:confirmed', false)
}

/** 画布内部分辨率取原图等比缩到最长边上限，既控内存也顺带完成导出尺寸限制 */
function setupCanvas(image: HTMLImageElement): void {
  const canvas = canvasRef.value
  if (!canvas || !image.naturalWidth || !image.naturalHeight) return

  const longestEdge = Math.max(image.naturalWidth, image.naturalHeight)
  const scale = Math.min(1, MASK_EXPORT_MAX_EDGE / longestEdge)
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  repaint()
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke): void {
  const [first, ...rest] = stroke.points
  if (!first) return

  ctx.fillStyle = MASK_BRUSH_COLOR
  ctx.strokeStyle = MASK_BRUSH_COLOR
  ctx.lineWidth = stroke.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // 单击也要留下圆点，否则轻点一下没有任何痕迹
  if (rest.length === 0) {
    ctx.beginPath()
    ctx.arc(first.x, first.y, stroke.width / 2, 0, Math.PI * 2)
    ctx.fill()
    return
  }

  ctx.beginPath()
  ctx.moveTo(first.x, first.y)
  for (const point of rest) ctx.lineTo(point.x, point.y)
  ctx.stroke()
}

function repaint(): void {
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  // 先铺白底：带透明通道的 PNG 导出 JPEG 后不会变黑
  ctx.fillStyle = MASK_CANVAS_BG_COLOR
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (sourceImage) ctx.drawImage(sourceImage, 0, 0, canvas.width, canvas.height)
  for (const stroke of strokes.value) drawStroke(ctx, stroke)
}

/** 指针坐标换算到画布坐标，CSS 缩放多少都不影响落点 */
function toCanvasPoint(event: PointerEvent): Point | null {
  const canvas = canvasRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  }
}

/** 滑块值是 CSS 显示像素，落笔时换算成画布线宽 */
function brushWidthInCanvas(): number {
  const canvas = canvasRef.value
  const rect = canvas?.getBoundingClientRect()
  if (!canvas || !rect?.width) return brushSize.value
  return brushSize.value * (canvas.width / rect.width)
}

function pushHistory(): void {
  const next = [...history.value, strokes.value.slice()]
  history.value =
    next.length > MASK_HISTORY_LIMIT ? next.slice(next.length - MASK_HISTORY_LIMIT) : next
}

function onPointerDown(event: PointerEvent): void {
  if (props.disabled || mode.value !== 'edit' || !imageReady.value) return
  // 多点触控只认第一根手指，第二根落下直接忽略
  if (activePointerId !== null) return

  const point = toCanvasPoint(event)
  if (!point) return

  event.preventDefault()
  activePointerId = event.pointerId
  const canvas = canvasRef.value
  canvas?.setPointerCapture(event.pointerId)

  pushHistory()
  const stroke: Stroke = { width: brushWidthInCanvas(), points: [point] }
  activeStroke = stroke
  strokes.value = [...strokes.value, stroke]

  const ctx = canvas?.getContext('2d')
  if (ctx) drawStroke(ctx, stroke)
}

function onPointerMove(event: PointerEvent): void {
  if (activePointerId !== event.pointerId || !activeStroke) return

  const ctx = canvasRef.value?.getContext('2d')
  if (!ctx) return

  // 高采样率设备合并事件，笔画更顺滑；不支持的浏览器退回单事件
  const samples =
    typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event]

  for (const sample of samples) {
    const point = toCanvasPoint(sample)
    if (!point) continue

    const points = activeStroke.points
    const last = points[points.length - 1]
    if (!last) continue
    if (Math.hypot(point.x - last.x, point.y - last.y) < MIN_POINT_DISTANCE) continue

    ctx.strokeStyle = MASK_BRUSH_COLOR
    ctx.lineWidth = activeStroke.width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(last.x, last.y)
    ctx.lineTo(point.x, point.y)
    ctx.stroke()

    points.push(point)
  }
}

function onPointerUp(event: PointerEvent): void {
  if (activePointerId !== event.pointerId) return
  const canvas = canvasRef.value
  if (canvas?.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
  activePointerId = null
  activeStroke = null
}

function undo(): void {
  if (!history.value.length) return
  const previous = history.value[history.value.length - 1]
  history.value = history.value.slice(0, -1)
  strokes.value = previous.slice()
  repaint()
}

function reset(): void {
  if (!strokes.value.length) return
  // 重置也进历史，误点后还能撤销回来
  pushHistory()
  strokes.value = []
  repaint()
}

function enterPreview(): void {
  mode.value = 'preview'
  repaint()
}

function exitPreview(): void {
  mode.value = 'edit'
}

function onConfirmChange(event: Event): void {
  emit('update:confirmed', (event.target as HTMLInputElement).checked)
}

function maskedFileName(originalName: string): string {
  const base = originalName.replace(/\.[^.]+$/, '') || 'photo'
  return `${base}-masked.jpg`
}

async function finish(): Promise<void> {
  // 多图流程把确认勾选收到表单层统一做一次，这里不再拦；单图用法仍要求先勾选
  if (props.showConfirm && !props.confirmed) {
    toast.error(formatMaskConfirmRequired())
    return
  }

  const canvas = canvasRef.value
  if (!canvas || !imageReady.value) return

  exporting.value = true
  try {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((result) => resolve(result), 'image/jpeg', MASK_EXPORT_QUALITY)
    })
    if (!blob) {
      toast.error(MESSAGES.MASK_EXPORT_FAILED)
      return
    }
    if (blob.size > props.maxBytes) {
      toast.error(MESSAGES.MASK_TOO_LARGE_AFTER_MASK)
      return
    }

    emit('masked', {
      blob,
      fileName: maskedFileName(props.file.name),
      mimeType: 'image/jpeg',
    })
    mode.value = 'preview'
  } finally {
    exporting.value = false
  }
}

onMounted(() => {
  void loadFile(props.file)
})

watch(
  () => props.file,
  (file) => {
    if (file) void loadFile(file)
  },
)

onBeforeUnmount(releaseImage)
</script>

<style scoped>
.mask {
  display: flex;
  flex-direction: column;
  gap: var(--lf-spacing-md);
  padding: var(--lf-spacing-lg);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-lg);
  background: var(--lf-color-surface);
}

.mask__title {
  margin: 0 0 var(--lf-spacing-xs);
  font-size: var(--lf-font-size-lg);
  line-height: 1.4;
}

.mask__desc {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.mask__stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 200px;
  border-radius: var(--lf-radius-md);
  background: var(--lf-color-bg);
  overflow: hidden;
}

.mask__canvas {
  display: block;
  width: 100%;
  height: auto;
  max-height: 60vh;
  object-fit: contain;
  cursor: crosshair;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

.mask__canvas--locked {
  cursor: default;
  pointer-events: none;
}

.mask__loading {
  position: absolute;
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
}

.mask__tools {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: space-between;
}

.mask__brush {
  display: flex;
  flex: 1;
  gap: var(--lf-spacing-sm);
  align-items: center;
  min-width: 220px;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.mask__brush-input {
  flex: 1;
  accent-color: var(--lf-color-primary);
  cursor: pointer;
}

.mask__brush-value {
  min-width: 32px;
  color: var(--lf-color-text);
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.mask__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
}

.mask__button,
.mask__submit {
  height: 36px;
  padding: 0 var(--lf-spacing-md);
  border: 1px solid var(--lf-color-border);
  border-radius: var(--lf-radius-sm);
  background: var(--lf-color-surface);
  color: var(--lf-color-text);
  font-size: var(--lf-font-size-sm);
}

.mask__button:hover:not(:disabled) {
  border-color: var(--lf-color-primary);
  color: var(--lf-color-primary);
}

.mask__button:disabled,
.mask__submit:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.mask__preview-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-sm);
  align-items: center;
  justify-content: space-between;
}

.mask__preview-tip {
  margin: 0;
  color: var(--lf-color-text-secondary);
  font-size: var(--lf-font-size-sm);
}

.mask__foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--lf-spacing-md);
  align-items: center;
  justify-content: space-between;
  padding-top: var(--lf-spacing-md);
  border-top: 1px solid var(--lf-color-border);
}

.mask__confirm {
  display: flex;
  flex: 1;
  gap: var(--lf-spacing-sm);
  align-items: flex-start;
  min-width: 240px;
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
  cursor: pointer;
}

.mask__confirm-hint {
  flex: 1;
  min-width: 240px;
  margin: 0;
  color: var(--lf-color-text-muted);
  font-size: var(--lf-font-size-sm);
  line-height: 1.5;
}

.mask__confirm-box {  flex: none;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  accent-color: var(--lf-color-primary);
  cursor: pointer;
}

.mask__submit {
  border-color: var(--lf-color-primary);
  background: var(--lf-color-primary);
  color: #fff;
}

.mask__submit:hover:not(:disabled) {
  border-color: var(--lf-color-primary-hover);
  background: var(--lf-color-primary-hover);
}
</style>
