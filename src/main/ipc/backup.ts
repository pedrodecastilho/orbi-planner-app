// O backup do cofre: um por dia, feito antes da primeira gravação do dia (ou quando a tela pede).

import { app, ipcMain } from 'electron'
import type { ResultadoDoBackup } from '../../shared/tipos'
import { lerCofreEscolhido } from '../configuracao'
import { fazerBackup, temBackupDeHoje, ultimoBackup } from '../cofre/backup'
import { dataComTracos } from '../cofre/datas'

// O dia em que o backup falhou (e ainda não deu certo): entra no resumo do dia como fato.
let falhouEm: string | null = null

// Se dois pedidos chegarem juntos, o segundo espera o primeiro em vez de zipar o cofre duas vezes.
let emAndamento: Promise<ResultadoDoBackup> | null = null

export function executarBackup(forcar: boolean): Promise<ResultadoDoBackup> {
  if (emAndamento) return emAndamento
  emAndamento = (async (): Promise<ResultadoDoBackup> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ultimo: null, erro: null }
    try {
      if (forcar || !temBackupDeHoje(cofre)) await fazerBackup(cofre)
      falhouEm = null
      return { ultimo: ultimoBackup(cofre), erro: null }
    } catch {
      falhouEm = dataComTracos(new Date())
      return { ultimo: ultimoBackup(cofre), erro: 'Não consegui fazer o backup do cofre.' }
    }
  })().finally(() => {
    emAndamento = null
  })
  return emAndamento
}

/** O dia em que o backup falhou (e ainda não deu certo), ou null. */
export function backupFalhouEm(): string | null {
  return falhouEm
}

export function registrarOBackup(): void {
  // Backup do dia: ao abrir a tela de foco, faz o backup se ainda não houve nenhum hoje.
  ipcMain.handle('backup-do-dia', () => executarBackup(false))

  // "Fazer backup agora": sempre faz um novo.
  ipcMain.handle('fazer-backup', () => executarBackup(true))
}
