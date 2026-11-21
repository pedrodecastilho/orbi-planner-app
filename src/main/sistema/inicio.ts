// "Iniciar com o Windows": o Windows abre o Orbi ao ligar o computador, já recolhido (barra compacta).
// Só vale no app instalado. Em desenvolvimento não registramos nada: o Windows guardaria o caminho do
// Electron de desenvolvimento, e não do Orbi.

import { app } from 'electron'
import { is } from '@electron-toolkit/utils'

/** O argumento que o Windows passa ao abrir o Orbi no início da sessão. */
export const ARGUMENTO_DE_INICIO = '--iniciado-pelo-windows'

export function aplicarInicioComWindows(ligado: boolean): void {
  if (is.dev) return
  app.setLoginItemSettings({ openAtLogin: ligado, args: ligado ? [ARGUMENTO_DE_INICIO] : [] })
}

/** Este Orbi foi aberto pelo Windows ao ligar o computador? */
export function abertoPeloWindows(): boolean {
  return process.argv.includes(ARGUMENTO_DE_INICIO)
}
