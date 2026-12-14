/**
 * 认领申请 mock 数据源
 *
 * 为什么单独一个文件：items.mock 需要在详情里带上「当前登录人在这件物品上的申请」，
 * claims.mock 需要读写同一批申请。两边都直接 import 这个模块，避免两个 mock 互相 import 成环。
 *
 * 存储口径：种子 + localStorage（key 带版本号）。认领申请是用户会反复回来看的东西，
 * 刷新就没了会让人以为提交失败，所以落盘；物品列表仍走内存（items.mock 维持原样）。
 * 若申请指向的临时物品在刷新后消失，列表会显示「该物品已不可查看」，不影响其它数据。
 *
 * 口径（03-api.md §3.3）：同一物品同一人只允许 1 条有效申请，有效状态见 04-status.md §3。
 */
import type { Claim } from '@/api/types'
import { ClaimStatus, CLAIM_STATUS_EFFECTIVE } from '@/constants/status'

/**
 * 种子申请：默认账号 1001（学号 2023123456，昵称「小李」）在 6 件物品上有申请，
 * 覆盖已完成 / 已选定 / 暂挂 / 待补充 / 待核验 / 已拒绝六种状态，
 * 另有 2 条属于其他同学，用来验证「我的认领」只返回自己的申请。
 *
 * 409～411 指向物品 22（归属 1001，待认领）：这三条是 LF-026 发布者核验的样本，
 * 覆盖待核验 / 待核验 / 待补充，可验证「通过后其余自动暂挂」。
 *
 * applicantName 直接写在种子里：1002～1004 没有对应的 mock 登录账号，
 * 无法靠 auth 反查昵称，若留空核验页会显示空白的「申请人」。
 */
const SEED_CLAIMS: readonly Claim[] = [
  {
    id: 401,
    itemId: 19,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.COMPLETED,
    createdAt: '2026-11-25T10:20:00+08:00',
    completedAt: '2026-11-27T16:40:00+08:00',
    lostDate: '2026-11-24',
    lostPlace: '体育馆篮球场',
    description: '球身用黑色马克笔写了班级简称',
  },
  {
    id: 402,
    itemId: 3,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.SELECTED,
    createdAt: '2026-12-05T19:00:00+08:00',
    lostDate: '2026-12-05',
    lostPlace: '东操场看台第三排',
    description: '杯底有一张蓝色卡通贴纸，杯盖内侧刻了两个字母',
  },
  {
    id: 403,
    itemId: 2,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.SUSPENDED,
    createdAt: '2026-12-06T13:10:00+08:00',
    lostDate: '2026-12-06',
    lostPlace: '第一食堂二楼',
    description: '卡号后四位 6621，姓名末字为「婷」',
  },
  {
    id: 404,
    itemId: 6,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.PENDING_SUPPLEMENT,
    createdAt: '2026-12-04T17:00:00+08:00',
    lostDate: '2026-12-04',
    lostPlace: '图书馆二楼自助借还机',
    description: '背面贴了卡通贴纸',
    supplementReason: '请补充贴纸的具体图案，以及外壳上的划痕位置',
  },
  {
    id: 405,
    itemId: 7,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.PENDING_VERIFY,
    createdAt: '2026-12-03T10:05:00+08:00',
    lostDate: '2026-12-03',
    lostPlace: '第二教学楼门厅',
    description: '伞柄内侧贴着一张快递标签，伞骨右侧有一处变形',
  },
  {
    id: 406,
    itemId: 8,
    applicantId: 1001,
    applicantName: '小李',
    claimStatus: ClaimStatus.REJECTED,
    createdAt: '2026-12-02T21:00:00+08:00',
    lostDate: '2026-12-02',
    lostPlace: '7 号宿舍楼下',
    description: '钥匙串上有一个蓝色钥匙扣',
    rejectReason: '描述的钥匙数量与物品不符，请核对后再说明',
  },
  {
    id: 407,
    itemId: 9,
    applicantId: 1002,
    applicantName: '小王',
    claimStatus: ClaimStatus.PENDING_VERIFY,
    createdAt: '2026-12-01T17:00:00+08:00',
    lostDate: '2026-12-01',
    lostPlace: '计算中心 A 区',
    description: 'U 盘内有一个以姓名命名的文件夹',
  },
  {
    id: 408,
    itemId: 17,
    applicantId: 1003,
    applicantName: '小张',
    claimStatus: ClaimStatus.SELECTED,
    createdAt: '2026-11-28T09:30:00+08:00',
    lostDate: '2026-11-28',
    lostPlace: '西球场',
    description: '护腕内侧绣了球衣号码',
  },
  {
    id: 409,
    itemId: 22,
    applicantId: 1002,
    applicantName: '小王',
    claimStatus: ClaimStatus.PENDING_VERIFY,
    createdAt: '2026-12-11T09:15:00+08:00',
    lostDate: '2026-12-10',
    lostPlace: '东操场看台',
    description: '杯盖内侧的裂纹在三点钟方向，杯身卡通图案是小熊',
  },
  {
    id: 410,
    itemId: 22,
    applicantId: 1003,
    applicantName: '小张',
    claimStatus: ClaimStatus.PENDING_VERIFY,
    createdAt: '2026-12-11T11:40:00+08:00',
    lostDate: '2026-12-10',
    lostPlace: '东操场跑道旁',
    description: '杯子是蓝色的，里面好像有一张纸条',
  },
  {
    id: 411,
    itemId: 22,
    applicantId: 1004,
    applicantName: '小陈',
    claimStatus: ClaimStatus.PENDING_SUPPLEMENT,
    createdAt: '2026-12-11T14:05:00+08:00',
    lostDate: '2026-12-10',
    lostPlace: '东操场',
    description: '我的水杯也是蓝色的',
    supplementReason: '请补充只有杯主才知道的细节，比如杯底或杯内有什么',
  },
]

/** 注册账号桶同一个思路：结构变化时换 key，旧数据自然失效 */
const CLAIMS_STORAGE_KEY = 'lf.mock.claims.v2'

function isClaimRecord(value: unknown): value is Claim {
  if (typeof value !== 'object' || value === null) return false
  const claim = value as Partial<Claim>
  return (
    typeof claim.id === 'number' &&
    typeof claim.itemId === 'number' &&
    typeof claim.applicantId === 'number' &&
    typeof claim.claimStatus === 'string' &&
    typeof claim.createdAt === 'string'
  )
}

function loadClaims(): Claim[] {
  try {
    const raw = window.localStorage.getItem(CLAIMS_STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) {
      const valid = parsed.filter(isClaimRecord)
      // 空桶也算有效（用户把种子全删了就该是空的），但只接受数组
      return valid.map((claim) => ({ ...claim }))
    }
  } catch {
    // 存储被禁用或内容损坏：回到种子，不阻塞页面
  }
  return SEED_CLAIMS.map((claim) => ({ ...claim }))
}

export const claims: Claim[] = loadClaims()

/** 自增 id：取现有最大值 +1，起点 500，刷新后不会发出重复 id */
let nextId = Math.max(500, ...claims.map((claim) => claim.id)) + 1

export function nextClaimId(): number {
  return nextId++
}

/** 写操作后落盘；写不进去只影响刷新后能否看到，当次会话不受影响 */
export function persistClaims(): void {
  try {
    window.localStorage.setItem(CLAIMS_STORAGE_KEY, JSON.stringify(claims))
  } catch {
    // 忽略配额满或被禁用
  }
}

export function findClaim(id: number): Claim | undefined {
  return claims.find((claim) => claim.id === id)
}

/** 某人在某物品上的有效申请：用于「不重复建申请」与详情页「已申请」按钮态 */
export function findEffectiveClaim(itemId: number, applicantId: number): Claim | undefined {
  return claims.find(
    (claim) =>
      claim.itemId === itemId &&
      claim.applicantId === applicantId &&
      CLAIM_STATUS_EFFECTIVE.includes(claim.claimStatus),
  )
}
