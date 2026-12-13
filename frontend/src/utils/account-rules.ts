/**
 * 账号规则：学号 / 昵称 / 密码
 *
 * 页面（即时反馈）与 mock（服务端口径）共用这一套，避免两处各写一套正则。
 * 所有数值都来自 `constants/config.ts`（暂定值，06 §3 表），本文件不写死数字。
 * 文案来自 `constants/messages.ts`，返回空串表示通过。
 *
 * 规则口径（LF-025，暂定值非需求裁定）：
 * - 学号：固定 10 位纯数字，全角数字先转半角；唯一性由服务端查（本文件不判重）
 * - 昵称：2～8 个字符（按 Unicode 码点计），中英文/数字/下划线/连字符，空格只能单个且不能首尾；禁止纯数字；允许重复
 * - 密码：8～64 位 ASCII 可见字符，不含空格与中文，至少含字母和数字，不得与学号相同，不做 trim
 */
import {
  ACCOUNT_LENGTH,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@/constants/config'
import {
  formatNicknameLength,
  formatPasswordRule,
  MESSAGES,
} from '@/constants/messages'

/** 学号：固定长度纯数字 */
const ACCOUNT_PATTERN = new RegExp(`^\\d{${ACCOUNT_LENGTH}}$`)

/** 昵称允许的字符：中英文、数字、下划线、连字符 */
const NICKNAME_CHAR = 'A-Za-z0-9_\\-\\u4e00-\\u9fa5'
/** 空格只允许单个出现在词之间：不能开头、结尾，也不能连续两个 */
const NICKNAME_PATTERN = new RegExp(`^[${NICKNAME_CHAR}]+(?: [${NICKNAME_CHAR}]+)*$`)
const NICKNAME_ALL_DIGITS_PATTERN = /^\d+$/

/** 密码字符集：ASCII 可见字符（0x21-0x7E），空格（0x20）与中文都被排除 */
const PASSWORD_CHARSET_PATTERN = /^[\x21-\x7e]+$/
const HAS_LETTER_PATTERN = /[A-Za-z]/
const HAS_DIGIT_PATTERN = /\d/

/**
 * 学号输入归一化：全角数字转半角（中文输入法很容易输成 ０１２…），再去首尾空白。
 * 注意只 trim，不删内部空格——内部有空格的输入应当被判为格式错误，而不是悄悄修正。
 */
export function normalizeAccount(raw: string): string {
  return raw
    .replace(/[\uff10-\uff19]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .trim()
}

/** 昵称输入归一化：只去首尾空白，中间空格保留（是否合法交给校验） */
export function normalizeNickname(raw: string): string {
  return raw.trim()
}

export function validateAccount(raw: string): string {
  const account = normalizeAccount(raw)
  if (!account) return MESSAGES.REGISTER_ACCOUNT_REQUIRED
  if (!ACCOUNT_PATTERN.test(account)) return MESSAGES.REGISTER_ACCOUNT_INVALID
  return ''
}

export function validateNickname(raw: string): string {
  const nickname = normalizeNickname(raw)
  if (!nickname) return MESSAGES.REGISTER_NICKNAME_REQUIRED

  // 按码点计长度，避免生僻字/代理对被算成两个字符
  const length = [...nickname].length
  if (length < NICKNAME_MIN_LENGTH || length > NICKNAME_MAX_LENGTH) {
    return formatNicknameLength(NICKNAME_MIN_LENGTH, NICKNAME_MAX_LENGTH)
  }
  if (!NICKNAME_PATTERN.test(nickname)) return MESSAGES.REGISTER_NICKNAME_CHARSET
  if (NICKNAME_ALL_DIGITS_PATTERN.test(nickname)) return MESSAGES.REGISTER_NICKNAME_ALL_DIGITS

  return ''
}

/**
 * 密码校验。
 * @param rawPassword 原样密码，**不 trim**：首尾空格是密码的一部分，登录必须逐字一致
 * @param account 已归一化的学号，用于拒绝「密码=学号」
 */
export function validatePassword(rawPassword: string, account: string): string {
  if (!rawPassword) return MESSAGES.REGISTER_PASSWORD_REQUIRED
  if (!PASSWORD_CHARSET_PATTERN.test(rawPassword)) return MESSAGES.REGISTER_PASSWORD_CHARSET
  if (rawPassword.length < PASSWORD_MIN_LENGTH || rawPassword.length > PASSWORD_MAX_LENGTH) {
    return formatPasswordRule(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  }
  if (!HAS_LETTER_PATTERN.test(rawPassword) || !HAS_DIGIT_PATTERN.test(rawPassword)) {
    return formatPasswordRule(PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH)
  }
  // 学号是纯数字，这条正常会被上面的「必须含字母」先拦下；
  // 保留它是防御性的：万一以后学号规则放宽到允许字母，这里仍然拦得住
  if (account && rawPassword === account) return MESSAGES.REGISTER_PASSWORD_SAME_AS_ACCOUNT

  return ''
}
