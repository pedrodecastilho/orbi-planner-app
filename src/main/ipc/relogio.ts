// O relógio do Pomodoro, a bandeja e o que acontece no fim de cada ciclo.

import { BrowserWindow, app, ipcMain } from 'electron'
import type { AcaoDoRelogio, EstadoDoRelogio } from '../../shared/relogio'
import { restanteAgora } from '../../shared/relogio'
import { lerCofreEscolhido } from '../configuracao'
import { lerConfiguracaoDoCofre } from '../pomodoro/configuracao'
import { Relogio } from '../pomodoro/relogio'
import { descreverAviso } from '../pomodoro/avisos'
import { somarPomodoro } from '../cofre/pomodoros'
import { lerLembretesDoCofre } from '../lembretes/formato'
import { ControleDeRecorrentes } from '../lembretes/recorrentes'
import {
  registrarPomodoroNoDiario,
  registrarSessaoNoDiario,
  registrarTempoNoDiario
} from '../cofre/diario'
import { gravarRelogio, lerRelogioGuardado, restaurar } from '../pomodoro/guardado'
import {
  apagarPendente,
  focoEmAberto,
  gravarPendente,
  pendenteDoRelogioGuardado,
  pendenteParaPerguntar,
  type Pendente
} from '../pomodoro/pendente'
import { dataComTracos } from '../cofre/datas'
import { RastreadorDeSessoes, type SessaoDeFoco } from '../pomodoro/sessoes'
import { RastreadorDeTempos, type TrechoDeTempo } from '../pomodoro/tempos'
import { criarBandeja } from '../bandeja'
import { atualizarABarra } from '../barra/barra'
import { nomeDeNotaValido } from '../cofre/caminhos'
import { executarBackup } from './backup'
import { lerConfiguracoes } from '../cofre/configuracoes'
import { notificarETocar, tocarSomDoOrbi } from './som'
import { mudarAReuniao, reuniaoAte } from './reuniao'

const ACOES_DO_RELOGIO: AcaoDoRelogio[] = [
  'alternar',
  'voltar',
  'zerar',
  'rotina',
  'lanche',
  'almoco',
  'concluir-rotina'
]

// O relógio do Pomodoro vive aqui (no processo principal) para continuar certo com a janela escondida.
// A tela só mostra o estado e pede: Espaço / "Iniciar foco" / "Retomar" (alternar) ou "Voltar ao foco".
// A tarefa que a tela mostra em foco: é nela que o Orbi soma o pomodoro no fim do ciclo.
let tarefaEmFoco: { arquivo: string; titulo: string } | null = null

async function contarPomodoro(arquivo: string): Promise<void> {
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return
  await executarBackup(false)
  somarPomodoro(cofre, arquivo)
}

// O Diário do dia soma todo ciclo de foco, com ou sem tarefa em foco.
async function contarNoDiario(): Promise<void> {
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return
  await executarBackup(false)
  registrarPomodoroNoDiario(cofre, lerConfiguracaoDoCofre(cofre).focoMin)
}

// Cada trecho de foco numa tarefa vira uma linha no Diário (e o resumo soma por tarefa).
async function guardarSessao(sessao: SessaoDeFoco, comBackup: boolean): Promise<void> {
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return
  if (comBackup) await executarBackup(false)
  registrarSessaoNoDiario(cofre, sessao)
}

// Cada trecho de pausa, lanche ou almoço soma os minutos de verdade no Diário (e entra no resumo).
async function guardarTempo(trecho: TrechoDeTempo, comBackup: boolean): Promise<void> {
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return
  if (comBackup) await executarBackup(false)
  registrarTempoNoDiario(cofre, trecho)
}

// Fim do dia: para o relógio e o zera. Se havia foco contando, o trecho é gravado no Diário antes
// (assim entra no resumo do dia). Preenchida em registrarORelogio.
let reiniciarODiaDoRelogio: () => Promise<void> = async () => {}
export function reiniciarODia(): Promise<void> {
  return reiniciarODiaDoRelogio()
}

// O estado do relógio para quem precisa olhar sem pedir à tela (a atualização só reinicia com ele parado).
let lerOEstadoDoRelogio: () => EstadoDoRelogio | null = () => null
export function estadoDoRelogioAgora(): EstadoDoRelogio | null {
  return lerOEstadoDoRelogio()
}

export function registrarORelogio(): void {
  const sessoes = new RastreadorDeSessoes()
  const tempos = new RastreadorDeTempos()
  const pastaDeDados = app.getPath('userData')
  // O relógio volta de onde parou (foco contando volta pausado; ver pomodoro/guardado.ts).
  const guardado = lerRelogioGuardado(pastaDeDados)
  const inicial = restaurar(guardado, Date.now())
  // Um foco que ficou em aberto de outro dia vira "pendente": o relógio começa do zero e a tela
  // pergunta, depois da rotina da manhã, se você quer continuar de onde parou.
  const deOntem = pendenteDoRelogioGuardado(guardado, Date.now())
  if (deOntem) gravarPendente(pastaDeDados, deOntem)
  let anterior: EstadoDoRelogio | null = inicial
  let anteriorDoTempo: EstadoDoRelogio | null = inicial
  let sessaoGravando: Promise<void> = Promise.resolve()
  let tempoGravando: Promise<void> = Promise.resolve()
  // Aberto com uma pausa ou um bloco já correndo (o Orbi foi fechado no meio): conta daqui para a frente.
  tempos.comecarEm(inicial, Date.now())
  // Os lembretes recorrentes contam o primeiro intervalo a partir de agora (quando o Orbi abriu).
  const recorrentes = new ControleDeRecorrentes(Date.now())
  const relogio = new Relogio({
    estadoInicial: inicial,
    lembretesDaPausa: () => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      return cofre ? recorrentes.coletar(lerLembretesDoCofre(cofre), new Date()) : []
    },
    lerConfiguracao: () => lerConfiguracaoDoCofre(lerCofreEscolhido(app.getPath('userData'))),
    aoMudar: (estado) => {
      const fechada = sessoes.observar(anterior, estado, Date.now(), tarefaEmFoco?.titulo ?? null)
      anterior = estado
      gravarRelogio(pastaDeDados, estado, Date.now(), tarefaEmFoco)
      if (fechada) sessaoGravando = guardarSessao(fechada, true)
      const trecho = tempos.observar(anteriorDoTempo, estado, Date.now())
      anteriorDoTempo = estado
      if (trecho) tempoGravando = guardarTempo(trecho, true)
      for (const janela of BrowserWindow.getAllWindows()) {
        if (!janela.isDestroyed()) janela.webContents.send('relogio-mudou', estado)
      }
    },
    aoConcluirARotina: () => {
      // O sino da rotina toca só aqui, ao concluí-la (marcar cada item é silencioso).
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (cofre && lerConfiguracoes(cofre).somConcluir) void tocarSomDoOrbi('concluir-tarefa')
    },
    aoDormir: () => {
      for (const janela of BrowserWindow.getAllWindows()) {
        if (!janela.isDestroyed()) janela.webContents.send('relogio-dormiu')
      }
    },
    aoAcontecer: (evento, estado) => {
      const aviso = descreverAviso(
        evento,
        estado.minutosDaFase,
        tarefaEmFoco?.titulo ?? null,
        estado.lembretes
      )
      void notificarETocar(aviso)
      // No fim de cada ciclo de foco (não da pausa), soma 1 pomodoro na tarefa que estava em foco.
      if (evento.tipo === 'fim-do-ciclo') {
        if (tarefaEmFoco) void contarPomodoro(tarefaEmFoco.arquivo)
        void contarNoDiario()
      }
    }
  })
  relogio.iniciar()
  lerOEstadoDoRelogio = () => relogio.estadoAtual()
  reiniciarODiaDoRelogio = async () => {
    // Encerrar o dia com um foco em aberto: guarda o que faltava para perguntar amanhã.
    const foco = focoEmAberto(relogio.estadoAtual(), Date.now())
    if (foco && tarefaEmFoco) {
      gravarPendente(pastaDeDados, {
        dia: dataComTracos(new Date()),
        tarefa: { arquivo: tarefaEmFoco.arquivo, titulo: tarefaEmFoco.titulo },
        foco
      })
    }
    relogio.reiniciar()
    await sessaoGravando
    await tempoGravando
  }
  // De 5 em 5 segundos o Orbi marca que está vivo: é daí que o foco recomeça se o app for fechado de repente.
  const batida = setInterval(
    () => gravarRelogio(pastaDeDados, relogio.estadoAtual(), Date.now(), tarefaEmFoco),
    5000
  )
  app.on('before-quit', () => clearInterval(batida))
  // O botão na barra de tarefas (selo e progresso) acompanha o relógio, uma vez por segundo.
  const barra = setInterval(
    () => atualizarABarra(relogio.estadoAtual(), tarefaEmFoco?.titulo ?? null),
    1000
  )
  app.on('before-quit', () => clearInterval(barra))
  app.on('before-quit', () => {
    relogio.parar()
    gravarRelogio(pastaDeDados, relogio.estadoAtual(), Date.now(), tarefaEmFoco)
    // Foco contando ao sair: a sessão acaba agora (sem backup, a gravação é na hora).
    const fechada = sessoes.encerrar(Date.now())
    if (fechada) void guardarSessao(fechada, false)
    const trecho = tempos.encerrar(Date.now())
    if (trecho) void guardarTempo(trecho, false)
  })

  // A tela avisa qual tarefa está em foco (ou null se não há nenhuma).
  ipcMain.handle('tarefa-em-foco', (_evento, tarefa: unknown): void => {
    const t = tarefa as { arquivo?: unknown; titulo?: unknown } | null
    tarefaEmFoco =
      t && nomeDeNotaValido(t.arquivo) && typeof t.titulo === 'string'
        ? { arquivo: t.arquivo, titulo: t.titulo }
        : null
  })

  // O foco pendente de um dia anterior (null se não há). Só a pergunta da tela decide o que fazer.
  ipcMain.handle('pendente-ler', (): Pendente | null =>
    pendenteParaPerguntar(pastaDeDados, dataComTracos(new Date()))
  )
  ipcMain.handle('pendente-continuar', (): EstadoDoRelogio => {
    const p = pendenteParaPerguntar(pastaDeDados, dataComTracos(new Date()))
    if (p) relogio.retomarFoco(p.foco)
    apagarPendente(pastaDeDados)
    return relogio.estadoAtual()
  })
  ipcMain.handle('pendente-descartar', (): void => apagarPendente(pastaDeDados))

  ipcMain.handle('relogio-estado', (): EstadoDoRelogio => relogio.estadoAtual())

  ipcMain.handle('relogio-agir', (_evento, acao: unknown): EstadoDoRelogio => {
    if (ACOES_DO_RELOGIO.includes(acao as AcaoDoRelogio)) relogio.agir(acao as AcaoDoRelogio)
    return relogio.estadoAtual()
  })

  // Ícone na bandeja: o menu mostra a tarefa de agora e o tempo, e o comando certo do relógio.
  criarBandeja({
    descricao: () => {
      const e = relogio.estadoAtual()
      const segundos = Math.ceil(restanteAgora(e, Date.now()) / 1000)
      const tempo = `${String(Math.floor(segundos / 60)).padStart(2, '0')}:${String(segundos % 60).padStart(2, '0')}`
      return tarefaEmFoco ? `${tarefaEmFoco.titulo} · ${tempo}` : 'Nada em foco'
    },
    rotuloDoRelogio: () => {
      const e = relogio.estadoAtual()
      if (!tarefaEmFoco) return null
      if (e.fase === 'parado') return 'Iniciar foco'
      if (e.fase === 'foco') return e.correndo ? 'Pausar' : 'Retomar'
      return null
    },
    alternarORelogio: () => relogio.agir('alternar'),
    reuniaoAte,
    mudarAReuniao: (minutos) => void mudarAReuniao(minutos)
  })
}
