// Os botões da barra de título própria: minimizar e esconder na bandeja (como o X de antes).

import { ipcMain } from 'electron'
import { esconderAJanela, janelaPrincipal } from '../janela'

export function registrarABarraDeTitulo(): void {
  ipcMain.handle('janela-minimizar', (): void => {
    janelaPrincipal()?.minimize()
  })
  ipcMain.handle('janela-esconder', (): void => esconderAJanela())
}
