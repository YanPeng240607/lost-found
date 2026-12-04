/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 接口前缀，默认 /api/v1 */
  readonly VITE_API_BASE_URL?: string
  /** 'true' 开启 mock，'false' 关闭；不配置时开发环境自动开启 */
  readonly VITE_USE_MOCK?: string
  /** 只对指定模块开 mock，逗号分隔，如 'items,auth' */
  readonly VITE_MOCK_MODULES?: string
  /** 开发代理目标，仅 vite dev server 使用 */
  readonly VITE_PROXY_TARGET?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
