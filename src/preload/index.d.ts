// Diz ao TypeScript o que existe em `window.api` (definido em index.ts).
declare global {
  interface Window {
    api: Record<string, never>
  }
}

export {}
