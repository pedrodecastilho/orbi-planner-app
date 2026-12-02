// Os botões da barra de título própria: recolher para a barra compacta (o acordeão fecha) e
// esconder na bandeja (o X), mais a versão mínima da barra recolhida.

import { ipcMain } from 'electron'
import { definirCompacto, esconderAJanela, estaMinima, mostrarABarra } from '../janela'

export function registrarABarraDeTitulo(): void {
  ipcMain.handle('janela-recolher', (): void => definirCompacto(true))
  ipcMain.handle('janela-esconder', (): void => esconderAJanela())
  // A janela recolhida tem a versão mínima (só o anel); o mouse por cima mostra a barra.
  ipcMain.handle('minima-ler', (): boolean => estaMinima())
  ipcMain.handle('barra-mostrar', (): void => mostrarABarra())
}
