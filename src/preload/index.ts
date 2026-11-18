// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.

import { contextBridge, ipcRenderer } from 'electron'
import type { EstadoInicial, ResultadoDaPreparacao } from '../shared/tipos'

const api = {
  estadoInicial: (): Promise<EstadoInicial> => ipcRenderer.invoke('estado-inicial'),
  escolherPasta: (): Promise<string | null> => ipcRenderer.invoke('escolher-pasta'),
  prepararCofre: (caminho: string): Promise<ResultadoDaPreparacao> =>
    ipcRenderer.invoke('preparar-cofre', caminho)
}

contextBridge.exposeInMainWorld('api', api)

export type OrbiApi = typeof api
