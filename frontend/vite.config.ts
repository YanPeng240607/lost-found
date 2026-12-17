import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const real = mode === 'api' || env.VITE_USE_MOCK === 'false'
  const target = env.VITE_PROXY_TARGET || 'http://127.0.0.1:3000'
  const proxy = { target, changeOrigin: true }
  return {
    plugins: [vue()],
    publicDir: real ? false : 'public',
    // 保留 R2 日常 mock 模式。联调命令显式使用同源 API，避免本地 .env 意外启用假数据。
    define: mode === 'api' ? {
      'import.meta.env.VITE_USE_MOCK': JSON.stringify('false'),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1'),
    } : {},
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      fs: { allow: ['.', '../shared'] },
      proxy: { '/api': proxy, ...(real ? { '/uploads': proxy } : {}) },
    },
    preview: { proxy: { '/api': proxy, '/uploads': proxy } },
  }
})
