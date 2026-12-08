import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  server: {
    port: 3000,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    // The Worker is the SSR environment. Cloudflare's Vite plugin also
    // generates the client assets, Wrangler config, and local workerd preview.
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tanstackStart(),
    // React's Vite plugin must come after Start's plugin.
    viteReact(),
  ],
})
