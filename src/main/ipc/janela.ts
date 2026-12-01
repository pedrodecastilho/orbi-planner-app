// Os botões da barra de título própria: recolher para a barra compacta (o acordeão fecha) e
// esconder na bandeja (o X).

import { ipcMain } from 'electron'
import { definirCompacto, esconderAJanela } from '../janela'

export function registrarABarraDeTitulo(): void {
  ipcMain.handle('janela-recolher', (): void => definirCompacto(true))
  ipcMain.handle('janela-esconder', (): void => esconderAJanela())
}
