// A janela do Kanban: abrir e ler as colunas.

import { app, ipcMain } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { lerConfiguracoes } from '../cofre/configuracoes'
import { lerKanban } from '../cofre/kanban'
import { atendimentoDaConfiguracao } from '../../shared/sla'
import { abrirOKanban } from '../janela-kanban'
import type { Kanban } from '../../shared/tipos'

export function registrarOKanban(): void {
  ipcMain.handle('abrir-kanban', (): void => abrirOKanban())
  ipcMain.handle('ler-kanban', (): Kanban => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    return cofre
      ? lerKanban(cofre, undefined, atendimentoDaConfiguracao(lerConfiguracoes(cofre)))
      : {
          cofreAcessivel: false,
          pendente: [],
          fazendo: [],
          concluida: [],
          bloqueada: [],
          aguardando: []
        }
  })
}
