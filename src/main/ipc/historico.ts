// O histórico de dias: ler a lista e o detalhe do Diário, e abrir o dia no Obsidian. Só leitura.

import { app, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { lerCofreEscolhido } from '../configuracao'
import { caminhoDoDiario } from '../cofre/diario'
import { diaValido, lerDetalheDoDia, listarDias } from '../cofre/historico'
import type { DetalheDoDia, ListaDoHistorico, ResultadoDaSemana } from '../../shared/historico'
import { dataComTracos } from '../cofre/datas'
import { caminhoDaSemana, gravarResumoSemanal, semanaValida } from '../cofre/semana'
import { executarBackup } from './backup'
import type { ResultadoSimples } from '../../shared/tipos'

async function abrirNoObsidian(caminho: string): Promise<ResultadoSimples> {
  try {
    await shell.openExternal(`obsidian://open?path=${encodeURIComponent(caminho)}`)
    return { ok: true }
  } catch {
    return { ok: false, erro: 'Não consegui abrir o Obsidian.' }
  }
}

export function registrarOHistorico(): void {
  // O resumo da semana de hoje: grava (ou atualiza) a nota. Antes da gravação, garante o backup do dia.
  ipcMain.handle('historico-gerar-semana', async (): Promise<ResultadoDaSemana> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    return gravarResumoSemanal(cofre, dataComTracos(new Date()))
  })

  ipcMain.handle(
    'historico-abrir-semana',
    async (_evento, semana: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre || !semanaValida(semana)) return { ok: false, erro: 'Pedido inválido.' }
      const caminho = caminhoDaSemana(cofre, semana)
      if (!existsSync(caminho)) return { ok: false, erro: 'Este resumo não está mais no cofre.' }
      return abrirNoObsidian(caminho)
    }
  )

  ipcMain.handle(
    'historico-listar',
    async (_evento, quantos: unknown): Promise<ListaDoHistorico> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre || typeof quantos !== 'number') return { dias: [], temMais: false }
      return listarDias(cofre, quantos)
    }
  )

  ipcMain.handle('historico-dia', async (_evento, dia: unknown): Promise<DetalheDoDia | null> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    return cofre ? lerDetalheDoDia(cofre, dia) : null
  })

  ipcMain.handle(
    'historico-abrir-no-obsidian',
    async (_evento, dia: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre || !diaValido(dia)) return { ok: false, erro: 'Pedido inválido.' }
      const caminho = caminhoDoDiario(cofre, dia)
      if (!existsSync(caminho)) return { ok: false, erro: 'Este diário não está mais no cofre.' }
      return abrirNoObsidian(caminho)
    }
  )
}
