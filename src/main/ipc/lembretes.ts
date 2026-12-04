// Lembretes de horário fixo e lembrete de fim do dia.

import { BrowserWindow, app, ipcMain } from 'electron'
import { lerCofreEscolhido } from '../configuracao'
import { cofreEstaPronto } from '../cofre/estrutura'
import { dataComTracos } from '../cofre/datas'
import { registrarLembreteFeito } from '../cofre/diario'
import { calcularResumo } from '../cofre/resumo'
import { lerConfiguracoes } from '../cofre/configuracoes'
import { diaJaEncerrado } from '../cofre/fimDoDia'
import { lerLembretesDoCofre } from '../lembretes/formato'
import { ControleDeFixos } from '../lembretes/fixos'
import { ControleDosAvisosDaRotina, itensComHoraPendentes } from '../lembretes/rotina'
import { lerRotinaDoCofre } from '../cofre/rotina'
import { lerTarefas } from '../cofre/tarefas'
import { ControleDoFimDoDia, HORA_DO_FIM_DO_DIA } from '../lembretes/fimDoDia'
import { minutosDaHora } from '../../shared/configuracoes'
import {
  botoesDoLembrete,
  type LembreteAtivo,
  type RespostaAoLembrete
} from '../../shared/lembretes'
import { executarBackup } from './backup'
import { notificarETocar } from './som'

// Lembretes de horário fixo (almoço, lanche): avisam na hora, sem esperar a pausa do Pomodoro.
// Aparecem na janela e na notificação do Windows (sem som do Windows), com Feito e Adiar 10 min.
export function registrarOsLembretesFixos(): void {
  const fixos = new ControleDeFixos()
  const fimDoDia = new ControleDoFimDoDia()
  const avisosDaRotina = new ControleDosAvisosDaRotina()

  const avisarOFimDoDia = (): void => {
    for (const janela of BrowserWindow.getAllWindows()) {
      if (!janela.isDestroyed()) janela.webContents.send('fim-do-dia-mudou', fimDoDia.ativo())
    }
  }

  // Só vale lembrar se hoje você concluiu algo e o dia ainda não foi encerrado.
  const valeLembrarDoFimDoDia = (): boolean => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !cofreEstaPronto(cofre)) return false
    const hoje = dataComTracos(new Date())
    return !diaJaEncerrado(cofre, hoje) && calcularResumo(cofre, hoje).concluidas.length > 0
  }

  const avisarATela = (): void => {
    const ativos = fixos.ativos()
    for (const janela of BrowserWindow.getAllWindows()) {
      if (!janela.isDestroyed()) janela.webContents.send('lembretes-mudaram', ativos)
    }
  }

  const passo = (): void => {
    const agora = new Date()
    let mudou = fixos.expirar(agora)
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (cofre) {
      const novos = fixos.verificar(lerLembretesDoCofre(cofre), agora)
      for (const lembrete of novos) {
        // Os mesmos botões da janela, na própria notificação do Windows.
        const botoes = botoesDoLembrete(lembrete.podeAdiar)
        void notificarETocar(
          { titulo: lembrete.titulo, texto: `São ${lembrete.hora}.`, som: 'lembrete' },
          {
            textos: botoes.map((b) => b.texto),
            aoApertar: (posicao) => {
              const botao = botoes[posicao]
              if (botao) void responderAoLembrete(lembrete.id, botao.resposta)
            }
          }
        )
      }
      if (novos.length > 0) mudou = true
    }
    if (mudou) avisarATela()

    // Itens da rotina com hora: avisam na hora marcada (só se o Rotina.md tem algum, para não ler à toa).
    if (cofre && cofreEstaPronto(cofre) && lerRotinaDoCofre(cofre).some((i) => i.hora !== null)) {
      const itens = itensComHoraPendentes(lerTarefas(cofre).tarefas, dataComTracos(agora))
      for (const aviso of avisosDaRotina.verificar(itens, agora)) {
        void notificarETocar({
          titulo: `Hora de: ${aviso.titulo}`,
          texto: `São ${aviso.hora}.`,
          som: 'lembrete'
        })
      }
    }

    const mudouOFim = fimDoDia.expirar(agora)
    const novoFim = fimDoDia.verificar(
      agora,
      minutosDaHora(lerConfiguracoes(cofre).fimDoDia) ?? HORA_DO_FIM_DO_DIA,
      valeLembrarDoFimDoDia
    )
    if (novoFim) {
      void notificarETocar({
        titulo: 'Fim do dia',
        texto: 'Quer encerrar o dia?',
        som: 'lembrete'
      })
    }
    if (mudouOFim || novoFim) avisarOFimDoDia()
  }

  const intervalo = setInterval(passo, 10_000)
  app.on('before-quit', () => clearInterval(intervalo))

  ipcMain.handle('lembretes-ativos', (): LembreteAtivo[] => fixos.ativos())

  ipcMain.handle('fim-do-dia-ativo', () => fimDoDia.ativo())
  ipcMain.handle('fim-do-dia-responder', (_evento, resposta: unknown) => {
    if (resposta === 'encerrar' || resposta === 'depois') {
      fimDoDia.responder(resposta, new Date())
      avisarOFimDoDia()
    }
    return fimDoDia.ativo()
  })

  // Feito grava no diário do dia (antes, garante o backup); Adiar volta em 10 minutos, uma vez.
  // Serve à janela e aos botões da notificação; se o aviso já foi respondido, não faz nada.
  async function responderAoLembrete(id: string, resposta: RespostaAoLembrete): Promise<void> {
    const resultado = fixos.responder(id, resposta, new Date())
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (resultado?.resultado === 'feito' && cofre) {
      await executarBackup(false)
      registrarLembreteFeito(cofre, resultado.titulo)
    }
    avisarATela()
  }

  ipcMain.handle(
    'lembrete-responder',
    async (_evento, id: unknown, resposta: unknown): Promise<LembreteAtivo[]> => {
      if (typeof id === 'string' && (resposta === 'feito' || resposta === 'adiar')) {
        await responderAoLembrete(id, resposta)
      }
      return fixos.ativos()
    }
  )
}
