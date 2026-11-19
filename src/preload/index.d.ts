// Diz ao TypeScript o que existe em `window.api` (definido em index.ts).
import type { OrbiApi } from './index'

declare global {
  interface Window {
    api: OrbiApi
  }
}
