import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages「專案站」網址為 https://<user>.github.io/<repo>/
// CI 會設定 VITE_BASE=/<repo>/；本機開發預設為 /
const base = process.env.VITE_BASE || '/'

export default defineConfig({
  base,
  plugins: [vue()],
})
