import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  server: {
    port: 3000,
  },
  resolve: {
    tsconfigPaths: true,
  },
  plugins: [
    tanstackStart(),
    // Nitro defaults to the Node server preset. Override with NITRO_PRESET
    // to target another runtime without changing the application code.
    nitro({ preset: process.env.NITRO_PRESET ?? 'node_server' }),
    // React's Vite plugin must come after Start's plugin.
    viteReact(),
  ],
})
