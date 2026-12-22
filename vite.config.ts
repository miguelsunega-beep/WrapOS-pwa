import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // Bibliotecas do PDF do orçamento (~200 KB) só baixam quando alguém abre um
      // orçamento — fora da instalação/atualização do app no celular.
      workbox: {
        globIgnores: ['**/jspdf*.js', '**/html2canvas*.js', '**/index.es*.js', '**/purify.es*.js'],
        // Fontes junto: a tela abre com a letra certa mesmo sem internet
        globPatterns: ['**/*.{js,css,html,woff2}'],
      },
      manifest: {
        name: 'WrapOS',
        short_name: 'WrapOS',
        // Visual Acetinado: abertura no fundo claro (o ThemeContext ajusta a cor da barra em tempo real)
        theme_color: '#f1f2f5',
        background_color: '#f1f2f5',
        display: 'standalone',
        icons: [
          { src: '/icon-192.png',          sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png',          sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ]
      }
    })
  ],
  optimizeDeps: {
    include: ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities', '@dnd-kit/accessibility'],
  },
})
