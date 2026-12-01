// Fim do dia: ver o resumo de hoje e encerrar (grava o Diário).

import { app, ipcMain } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { cofreEstaPronto } from '../cofre/estrutura'
import { dataComTracos } from '../cofre/datas'
import { gravarFimDoDia } from '../cofre/diario'
import { calcularResumo } from '../cofre/resumo'
import { lerConfiguracoes } from '../cofre/configuracoes'
import type { ResultadoDoEncerramento, ResultadoDoResumo } from '../../shared/resumo'
import { backupFalhouEm, executarBackup } from './backup'
import { reiniciarODia } from './relogio'
import { tocarSomDoOrbi } from './som'

export function registrarOResumo(): void {
  // Fim do dia: ver o resumo de hoje (não grava nada) e encerrar (grava o Diário do dia).
  ipcMain.handle('resumo-do-dia', (): ResultadoDoResumo => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !cofreEstaPronto(cofre)) return { ok: false, erro: 'Não encontrei o cofre.' }
    const hoje = dataComTracos(new Date())
    const resumo = calcularResumo(cofre, hoje)
    if (backupFalhouEm() === hoje) resumo.backupFalhou = true
    return { ok: true, resumo }
  })

  ipcMain.handle('encerrar-o-dia', async (): Promise<ResultadoDoEncerramento> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !cofreEstaPronto(cofre)) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    await reiniciarODia() // o relógio para e zera; o foco que estava contando entra no resumo
    const dia = dataComTracos(new Date())
    const resumo = calcularResumo(cofre, dia)
    if (backupFalhouEm() === dia) resumo.backupFalhou = true
    if (!gravarFimDoDia(cofre, resumo, 'manual')) {
      return { ok: false, erro: 'Não consegui gravar o Diário.' }
    }
    if (lerConfiguracoes(cofre).somEncerrar) void tocarSomDoOrbi('encerrar-o-dia')
    return { ok: true, resumo, arquivo: `Orbi/Diario/${dia}.md` }
  })
}
