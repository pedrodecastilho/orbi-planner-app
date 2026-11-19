// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.

import { contextBridge, ipcRenderer } from 'electron'
import type {
  EstadoInicial,
  FilaDeFoco,
  PedidoDeCaptura,
  ResultadoDaCaptura,
  ResultadoDaPreparacao,
  ResultadoDeStatus,
  ResultadoDoBackup,
  StatusTarefa
} from '../shared/tipos'

const api = {
  estadoInicial: (): Promise<EstadoInicial> => ipcRenderer.invoke('estado-inicial'),
  escolherPasta: (): Promise<string | null> => ipcRenderer.invoke('escolher-pasta'),
  prepararCofre: (caminho: string): Promise<ResultadoDaPreparacao> =>
    ipcRenderer.invoke('preparar-cofre', caminho),
  lerFila: (puladas: string[]): Promise<FilaDeFoco> => ipcRenderer.invoke('ler-fila', puladas),
  mudarStatus: (arquivo: string, status: StatusTarefa): Promise<ResultadoDeStatus> =>
    ipcRenderer.invoke('mudar-status', arquivo, status),
  capturarTarefa: (pedido: PedidoDeCaptura): Promise<ResultadoDaCaptura> =>
    ipcRenderer.invoke('capturar-tarefa', pedido),
  backupDoDia: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('backup-do-dia'),
  fazerBackup: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('fazer-backup')
}

contextBridge.exposeInMainWorld('api', api)

export type OrbiApi = typeof api
