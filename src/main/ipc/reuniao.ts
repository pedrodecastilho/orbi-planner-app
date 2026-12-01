// O modo reunião: a tela, a bandeja e o resto do app mudam e leem o estado por aqui.

import { BrowserWindow, ipcMain } from 'electron'
import { horaDoFim } from '../../shared/reuniao'
import { definirDicaDaBandeja } from '../bandeja'
import { ModoReuniao } from '../sistema/reuniao'

const modo = new ModoReuniao()
let aoAcabar: ReturnType<typeof setTimeout> | undefined

/** Até quando o modo reunião vale (ms desde 1970), ou null. */
export function reuniaoAte(): number | null {
  return modo.ate(Date.now())
}

function avisar(): void {
  const ate = reuniaoAte()
  definirDicaDaBandeja(ate === null ? 'Orbi' : `Orbi · modo reunião até ${horaDoFim(ate)}`)
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.isDestroyed()) janela.webContents.send('reuniao-mudou', ate)
  }
}

/** Liga por 30, 60 ou 120 minutos; 0 desliga. Devolve até quando vale (ou null). */
export function mudarAReuniao(minutos: unknown): number | null {
  clearTimeout(aoAcabar)
  if (minutos === 0) modo.desligar()
  else modo.ligar(minutos, Date.now())
  const ate = reuniaoAte()
  if (ate !== null) aoAcabar = setTimeout(avisar, ate - Date.now() + 100)
  avisar()
  return ate
}

export function registrarAReuniao(): void {
  ipcMain.handle('reuniao-ate', (): number | null => reuniaoAte())
  ipcMain.handle('reuniao-definir', (_evento, minutos: unknown): number | null =>
    mudarAReuniao(minutos)
  )
}
