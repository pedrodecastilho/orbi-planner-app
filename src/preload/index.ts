// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.

import { contextBridge, ipcRenderer } from 'electron'
import type {
  EstadoInicial,
  FilaDeFoco,
  PedidoDeCaptura,
  PedidoDeEdicao,
  ResultadoDaEdicao,
  ResultadoDoAdiamento,
  ResultadoSimples,
  ResultadoDaCaptura,
  ResultadoDaPreparacao,
  ResultadoDeStatus,
  ResultadoDoBackup,
  StatusTarefa,
  Tarefa
} from '../shared/tipos'

const api = {
  estadoInicial: (): Promise<EstadoInicial> => ipcRenderer.invoke('estado-inicial'),
  escolherPasta: (): Promise<string | null> => ipcRenderer.invoke('escolher-pasta'),
  prepararCofre: (caminho: string): Promise<ResultadoDaPreparacao> =>
    ipcRenderer.invoke('preparar-cofre', caminho),
  lerFila: (puladas: string[], acompanhando: Tarefa | null): Promise<FilaDeFoco> =>
    ipcRenderer.invoke('ler-fila', puladas, acompanhando),
  restaurarTarefa: (tarefa: Tarefa): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('restaurar-tarefa', tarefa),
  editarTarefa: (pedido: PedidoDeEdicao): Promise<ResultadoDaEdicao> =>
    ipcRenderer.invoke('editar-tarefa', pedido),
  adiarTarefa: (arquivo: string, ate: 'amanha' | string | null): Promise<ResultadoDoAdiamento> =>
    ipcRenderer.invoke('adiar-tarefa', arquivo, ate),
  abrirNoObsidian: (arquivo: string): Promise<ResultadoSimples> =>
    ipcRenderer.invoke('abrir-no-obsidian', arquivo),
  mudarStatus: (arquivo: string, status: StatusTarefa): Promise<ResultadoDeStatus> =>
    ipcRenderer.invoke('mudar-status', arquivo, status),
  capturarTarefa: (pedido: PedidoDeCaptura): Promise<ResultadoDaCaptura> =>
    ipcRenderer.invoke('capturar-tarefa', pedido),
  backupDoDia: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('backup-do-dia'),
  fazerBackup: (): Promise<ResultadoDoBackup> => ipcRenderer.invoke('fazer-backup')
}

contextBridge.exposeInMainWorld('api', api)

export type OrbiApi = typeof api
