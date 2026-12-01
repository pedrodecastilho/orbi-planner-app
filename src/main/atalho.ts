// O atalho global de captura: funciona mesmo com o Orbi escondido na bandeja ou outro programa à frente.

import { globalShortcut } from 'electron'
import { enviarComando } from './janela'

let registrado = ''

function registrar(atalho: string): boolean {
  try {
    return globalShortcut.register(atalho, () => enviarComando('capturar'))
  } catch {
    return false // combinação que o Windows não aceita
  }
}

/**
 * Troca o atalho global. Vazio desliga. Devolve false se não deu (outro programa já usa a combinação);
 * nesse caso o atalho de antes continua valendo.
 */
export function trocarAtalho(novo: string): boolean {
  if (novo === registrado) return true
  const antigo = registrado
  if (antigo) globalShortcut.unregister(antigo)
  registrado = ''
  if (!novo) return true
  const ok = registrar(novo)
  if (ok) {
    registrado = novo
    return true
  }
  if (antigo && registrar(antigo)) registrado = antigo
  return false
}

/** Libera o atalho ao sair. */
export function soltarOAtalho(): void {
  globalShortcut.unregisterAll()
  registrado = ''
}
