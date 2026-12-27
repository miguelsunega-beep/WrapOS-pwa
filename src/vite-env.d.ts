/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WhatsApp que recebe "quero assinar" (só números, com 55). */
  readonly VITE_WHATSAPP_VENDAS?: string
}
