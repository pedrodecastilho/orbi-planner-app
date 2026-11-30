// Os "pedidos" que a tela pode fazer ao processo principal. Cada um tem um nome (canal);
// a ponte (src/preload) expõe só estes e nada mais.

import { BrowserWindow, Notification, app, dialog, ipcMain, shell } from 'electron'
import { statSync } from 'node:fs'
import { isAbsolute } from 'node:path'
import { is } from '@electron-toolkit/utils'
import type { AcaoDoRelogio, EstadoDoRelogio } from '../shared/relogio'

const ACOES_DO_RELOGIO: AcaoDoRelogio[] = [
  'alternar',
  'voltar',
  'zerar',
  'rotina',
  'lanche',
  'almoco'
]
import type {
  EstadoInicial,
  FilaDeFoco,
  ItemDaRotinaDoDia,
  PedidoDeCaptura,
  PedidoDeEdicao,
  Prioridade,
  ResultadoDaEdicao,
  ResultadoDoAdiamento,
  ResultadoSimples,
  ResultadoDaCaptura,
  ResultadoDaPreparacao,
  ResultadoDeStatus,
  ResultadoDoBackup,
  StatusTarefa,
  SugestaoDeCofre
} from '../shared/tipos'
import { gravarCofreEscolhido, lerCofreEscolhido } from './configuracao'
import { detectarCofreDoObsidian } from './cofre/detectar'
import { cofreEstaPronto, prepararCofre } from './cofre/estrutura'
import { fazerBackup, temBackupDeHoje, ultimoBackup } from './cofre/backup'
import { itensDaRotinaDoDia, lerTarefas, montarFilaDeFoco } from './cofre/tarefas'
import { mudarStatusDaTarefa } from './cofre/status'
import { ehTarefa, restaurarTarefa } from './cofre/restauro'
import { caminhoDaNota, dataValida, definirAdiamento, editarTarefa } from './cofre/edicao'
import { TAMANHO_MAXIMO_DO_TITULO, criarTarefa } from './cofre/captura'
import { dataComTracos } from './cofre/datas'
import { lerConfiguracaoDoCofre } from './pomodoro/configuracao'
import { Relogio } from './pomodoro/relogio'
import { descreverAviso, type Aviso, type NomeDoSom } from './pomodoro/avisos'
import { naoPerturbarLigado } from './sistema/naoPerturbar'
import { somarPomodoro } from './cofre/pomodoros'
import { atualizarModeloAntigoDosLembretes, lerLembretesDoCofre } from './lembretes/formato'
import { ControleDeRecorrentes } from './lembretes/recorrentes'
import { ControleDeFixos } from './lembretes/fixos'
import {
  gravarFimDoDia,
  registrarLembreteFeito,
  registrarPomodoroNoDiario,
  registrarSessaoNoDiario
} from './cofre/diario'
import { gravarRelogio, lerRelogioGuardado, restaurar } from './pomodoro/guardado'
import { RastreadorDeSessoes, type SessaoDeFoco } from './pomodoro/sessoes'
import { calcularResumo } from './cofre/resumo'
import { criarBandeja } from './bandeja'
import { atualizarABarra } from './barra/barra'
import { aplicarOpcoesDaJanela, definirCompacto, estaCompacto, mostrarAJanela } from './janela'
import { aplicarInicioComWindows } from './sistema/inicio'
import { restanteAgora } from '../shared/relogio'
import { camposInvalidos, lerConfiguracoes, salvarConfiguracoes } from './cofre/configuracoes'
import { minutosDaHora } from '../shared/configuracoes'
import type { Configuracoes, ResultadoDaConfiguracao } from '../shared/configuracoes'
import { diaJaEncerrado, diasParaEncerrar, encerrarAutomaticamente } from './cofre/fimDoDia'
import { ControleDoFimDoDia, HORA_DO_FIM_DO_DIA } from './lembretes/fimDoDia'
import type { ResultadoDoEncerramento, ResultadoDoResumo } from '../shared/resumo'
import type { LembreteAtivo } from '../shared/lembretes'
import { nomeDeNotaValido } from './cofre/caminhos'
import { prepararRotinaDoDia, rotinaPrecisaDeTrabalho } from './cofre/rotina'

// Durante o desenvolvimento (npm run dev) o Orbi NÃO sugere o seu cofre real do Obsidian:
// sugere uma pasta de teste. Para usar outra pasta de teste, defina ORBI_COFRE.
const PASTA_DE_TESTE = 'C:\\Dev\\orbi-cofre-teste'

function sugerirCofre(): SugestaoDeCofre | null {
  if (is.dev) {
    return { caminho: process.env['ORBI_COFRE'] ?? PASTA_DE_TESTE, origem: 'teste' }
  }
  const caminho = detectarCofreDoObsidian(app.getPath('appData'))
  return caminho ? { caminho, origem: 'obsidian' } : null
}

function ehPasta(caminho: string): boolean {
  try {
    return statSync(caminho).isDirectory()
  } catch {
    return false
  }
}

export function registrarPedidos(): void {
  // "Iniciar com o Windows" segue o que está nas Configurações (só vale no app instalado).
  const cofreAtual = lerCofreEscolhido(app.getPath('userData'))
  if (cofreAtual) aplicarInicioComWindows(lerConfiguracoes(cofreAtual).iniciarComWindows)

  registrarORelogio()
  registrarOsLembretesFixos()

  // Ao abrir: já existe um cofre escolhido e pronto? Se não, qual pasta sugerir?
  ipcMain.handle('estado-inicial', (): EstadoInicial => {
    const escolhido = lerCofreEscolhido(app.getPath('userData'))
    if (escolhido && ehPasta(escolhido) && cofreEstaPronto(escolhido)) {
      return { cofre: escolhido, sugestao: null }
    }
    return { cofre: null, sugestao: sugerirCofre() }
  })

  // "Escolher outra pasta": abre a janela de escolher pasta do Windows.
  ipcMain.handle('escolher-pasta', async (): Promise<string | null> => {
    const resposta = await dialog.showOpenDialog({
      title: 'Escolher a pasta do cofre',
      properties: ['openDirectory', 'createDirectory']
    })
    return resposta.canceled ? null : (resposta.filePaths[0] ?? null)
  })

  // "Usar este cofre": cria a pasta Orbi e guarda a escolha.
  ipcMain.handle('preparar-cofre', (_evento, caminho: unknown): ResultadoDaPreparacao => {
    // A tela é "de fora": conferimos o que ela manda antes de mexer em disco.
    if (typeof caminho !== 'string' || !isAbsolute(caminho)) {
      throw new Error('Caminho de pasta inválido.')
    }
    const resultado = prepararCofre(caminho)
    gravarCofreEscolhido(app.getPath('userData'), caminho)
    return resultado
  })

  // Os itens da rotina de hoje (a lista do bloco da Rotina da manhã).
  ipcMain.handle('rotina-do-dia', (): ItemDaRotinaDoDia[] => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return []
    return itensDaRotinaDoDia(lerTarefas(cofre).tarefas, dataComTracos(new Date()))
  })

  // A fila de tarefas: relida do cofre a cada pedido (o Markdown é a única fonte da verdade).
  ipcMain.handle(
    'ler-fila',
    async (_evento, puladas: unknown, acompanhando: unknown): Promise<FilaDeFoco> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) {
        return {
          cofreAcessivel: false,
          cofre: null,
          mudanca: null,
          rotina: null,
          atual: null,
          proxima: null,
          naFila: 0,
          adiadas: 0,
          total: 0,
          ignoradas: 0
        }
      }
      await prepararARotinaDeHoje(cofre)
      atualizarModeloAntigoDosLembretes(cofre)
      const lista = Array.isArray(puladas) ? puladas.filter((p) => typeof p === 'string') : []
      const antes = ehTarefa(acompanhando) ? acompanhando : null
      return montarFilaDeFoco(cofre, lista, undefined, antes)
    }
  )

  // "Restaurar a tarefa": recria a nota apagada, só com os campos (o texto das anotações não volta).
  ipcMain.handle('restaurar-tarefa', (_evento, tarefa: unknown): ResultadoSimples => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !ehTarefa(tarefa)) return { ok: false, erro: 'Pedido inválido.' }
    return restaurarTarefa(cofre, tarefa)
  })

  // Concluir e Desfazer mudam só o campo `status` da nota. Antes de gravar, garante o backup do dia.
  ipcMain.handle('mudar-status', async (_evento, arquivo: unknown, status: unknown) => {
    return mudarStatus(arquivo, status)
  })

  // Editar: título (renomeia a nota), prioridade e prazo. Antes de gravar, garante o backup do dia.
  ipcMain.handle('editar-tarefa', async (_evento, pedido: unknown): Promise<ResultadoDaEdicao> => {
    const p = pedido as Partial<PedidoDeEdicao> | null
    const prioridades: Array<Prioridade | null> = ['alta', 'media', 'baixa', null]
    if (
      !p ||
      typeof p.arquivo !== 'string' ||
      typeof p.titulo !== 'string' ||
      p.titulo.length > TAMANHO_MAXIMO_DO_TITULO * 3 ||
      !prioridades.includes(p.prioridade ?? null) ||
      (p.prazo !== null && p.prazo !== undefined && !dataValida(p.prazo))
    ) {
      return { ok: false, erro: 'Pedido de edição inválido.' }
    }
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    return editarTarefa(cofre, p.arquivo, {
      titulo: p.titulo,
      prioridade: p.prioridade ?? null,
      prazo: p.prazo ?? null
    })
  })

  // "Deixar para amanhã" (ate = 'amanha') e o Desfazer (ate = a data anterior ou null).
  ipcMain.handle(
    'adiar-tarefa',
    async (_evento, arquivo: unknown, ate: unknown): Promise<ResultadoDoAdiamento> => {
      if (typeof arquivo !== 'string' || !(ate === null || ate === 'amanha' || dataValida(ate))) {
        return { ok: false, erro: 'Pedido inválido.' }
      }
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
      await executarBackup(false)
      const data = ate === 'amanha' ? dataDoPrazo('amanha', new Date()) : ate
      return definirAdiamento(cofre, arquivo, data)
    }
  )

  // "Abrir no Obsidian": o Windows entrega o endereço obsidian:// ao Obsidian (testado no protótipo).
  ipcMain.handle(
    'abrir-no-obsidian',
    async (_evento, arquivo: unknown): Promise<ResultadoSimples> => {
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      const caminho = cofre ? caminhoDaNota(cofre, arquivo) : null
      if (!caminho) return { ok: false, erro: 'Esta tarefa não está mais no cofre.' }
      try {
        await shell.openExternal(`obsidian://open?path=${encodeURIComponent(caminho)}`)
        return { ok: true }
      } catch {
        return { ok: false, erro: 'Não consegui abrir o Obsidian.' }
      }
    }
  )

  // Captura: cria a nota da tarefa. Antes da primeira gravação do dia garante que existe backup.
  ipcMain.handle(
    'capturar-tarefa',
    async (_evento, pedido: unknown): Promise<ResultadoDaCaptura> => {
      const p = pedido as Partial<PedidoDeCaptura> | null
      // A tela é "de fora": conferimos cada campo antes de gravar qualquer coisa.
      if (
        !p ||
        typeof p.titulo !== 'string' ||
        p.titulo.length > TAMANHO_MAXIMO_DO_TITULO * 3 ||
        (p.prioridade !== null && p.prioridade !== 'alta') ||
        (p.prazo !== null && p.prazo !== 'hoje' && p.prazo !== 'amanha')
      ) {
        return { ok: false, erro: 'Pedido de captura inválido.' }
      }
      const cofre = lerCofreEscolhido(app.getPath('userData'))
      if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }

      await executarBackup(false)

      try {
        const agora = new Date()
        const prazo = p.prazo === null ? null : dataDoPrazo(p.prazo, agora)
        const tarefa = criarTarefa(
          cofre,
          { titulo: p.titulo, prioridade: p.prioridade, prazo },
          agora
        )
        return { ok: true, tarefa }
      } catch (erro) {
        return { ok: false, erro: erro instanceof Error ? erro.message : 'Não consegui capturar.' }
      }
    }
  )

  // Backup do dia: ao abrir a tela de foco, faz o backup se ainda não houve nenhum hoje.
  ipcMain.handle('backup-do-dia', () => executarBackup(false))

  // "Fazer backup agora": sempre faz um novo.
  ipcMain.handle('fazer-backup', () => executarBackup(true))

  // Configurações: a tela lê e grava; quem grava é só este lado (Configuracoes.md).
  ipcMain.handle('configuracoes-ler', (): Configuracoes => {
    return lerConfiguracoes(lerCofreEscolhido(app.getPath('userData')))
  })
  ipcMain.handle('configuracoes-salvar', (_evento, pedido: unknown): ResultadoDaConfiguracao => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
    const resultado = salvarConfiguracoes(cofre, pedido)
    if (resultado.ok) {
      aplicarInicioComWindows(resultado.configuracoes.iniciarComWindows)
      aplicarOpcoesDaJanela({
        semprePorCima: resultado.configuracoes.semprePorCima,
        expandirPara: resultado.configuracoes.expandirPara
      })
    }
    return resultado
  })

  // Janela cheia ou barra compacta: quem decide é a tela; aqui só se muda o tamanho.
  ipcMain.handle('compacto-ler', (): boolean => estaCompacto())
  ipcMain.handle('compacto-definir', (_evento, ligado: unknown): void => {
    if (typeof ligado === 'boolean') definirCompacto(ligado)
  })

  // Campos de Configuracoes.md com valor inválido (o Orbi usa o padrão): a tela avisa e diz onde.
  ipcMain.handle('configuracoes-invalidas', (): string[] =>
    camposInvalidos(lerCofreEscolhido(app.getPath('userData')))
  )

  // "Silenciar por 1 hora": devolve até quando está silenciado (ms desde 1970) ou null.
  ipcMain.handle('silenciado-ate', (): number | null => silenciadoAgora())
  ipcMain.handle('silenciar', (_evento, ligar: unknown): number | null => {
    silenciadoAte = ligar === true ? Date.now() + 60 * 60_000 : null
    return silenciadoAte
  })

  // Fim do dia: ver o resumo de hoje (não grava nada) e encerrar (grava o Diário do dia).
  ipcMain.handle('resumo-do-dia', (): ResultadoDoResumo => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !cofreEstaPronto(cofre)) return { ok: false, erro: 'Não encontrei o cofre.' }
    const hoje = dataComTracos(new Date())
    const resumo = calcularResumo(cofre, hoje)
    if (backupFalhouEm === hoje) resumo.backupFalhou = true
    return { ok: true, resumo }
  })

  ipcMain.handle('encerrar-o-dia', async (): Promise<ResultadoDoEncerramento> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre || !cofreEstaPronto(cofre)) return { ok: false, erro: 'Não encontrei o cofre.' }
    await executarBackup(false)
    const dia = dataComTracos(new Date())
    const resumo = calcularResumo(cofre, dia)
    if (backupFalhouEm === dia) resumo.backupFalhou = true
    if (!gravarFimDoDia(cofre, resumo, 'manual')) {
      return { ok: false, erro: 'Não consegui gravar o Diário.' }
    }
    if (lerConfiguracoes(cofre).somEncerrar) void tocarSomDoOrbi('encerrar-o-dia')
    return { ok: true, resumo, arquivo: `Orbi/Diario/${dia}.md` }
  })
}

const STATUS_VALIDOS: StatusTarefa[] = ['pendente', 'fazendo', 'concluida']

async function mudarStatus(arquivo: unknown, status: unknown): Promise<ResultadoDeStatus> {
  if (typeof arquivo !== 'string' || !STATUS_VALIDOS.includes(status as StatusTarefa)) {
    return { ok: false, erro: 'Pedido inválido.' }
  }
  const cofre = lerCofreEscolhido(app.getPath('userData'))
  if (!cofre) return { ok: false, erro: 'Não encontrei o cofre.' }
  await executarBackup(false)
  const resultado = mudarStatusDaTarefa(cofre, arquivo, status as StatusTarefa)
  if (resultado.ok && status === 'concluida' && lerConfiguracoes(cofre).somConcluir) {
    void tocarSomDoOrbi('concluir-tarefa')
  }
  return resultado
}

// Na primeira abertura do dia (ou quando a data vira com o Orbi aberto), os itens do Rotina.md viram
// tarefas. Antes da primeira gravação, garante o backup do dia. Pedidos juntos esperam o mesmo trabalho.
let preparandoARotina: Promise<void> | null = null

// Dias que ficaram sem "Encerrar o dia" (você esqueceu) são encerrados na primeira abertura seguinte.
// Confere uma vez por dia (e de novo se o cofre mudar).
let diaConferido: string | null = null

async function encerrarOsDiasAbertos(cofre: string): Promise<void> {
  const hoje = dataComTracos(new Date())
  const chave = `${cofre}|${hoje}`
  if (diaConferido === chave) return
  const dias = diasParaEncerrar(cofre, hoje)
  if (dias.length > 0) {
    await executarBackup(false)
    encerrarAutomaticamente(cofre, dias)
  }
  diaConferido = chave
}

function prepararARotinaDeHoje(cofre: string): Promise<void> {
  if (preparandoARotina) return preparandoARotina
  preparandoARotina = (async (): Promise<void> => {
    await encerrarOsDiasAbertos(cofre) // antes de a rotina reiniciar as notas de ontem
    if (!rotinaPrecisaDeTrabalho(cofre)) return
    await executarBackup(false)
    prepararRotinaDoDia(cofre)
  })()
    .catch(() => undefined)
    .finally(() => {
      preparandoARotina = null
    })
  return preparandoARotina
}

function dataDoPrazo(prazo: 'hoje' | 'amanha', agora: Date): string {
  const dia = new Date(agora)
  if (prazo === 'amanha') dia.setDate(dia.getDate() + 1)
  return dataComTracos(dia)
}

// O dia em que o backup falhou (e ainda não deu certo): entra no resumo do dia como fato.
let backupFalhouEm: string | null = null

// Se dois pedidos chegarem juntos, o segundo espera o primeiro em vez de zipar o cofre duas vezes.
let emAndamento: Promise<ResultadoDoBackup> | null = null

function executarBackup(forcar: boolean): Promise<ResultadoDoBackup> {
  if (emAndamento) return emAndamento
  emAndamento = (async (): Promise<ResultadoDoBackup> => {
    const cofre = lerCofreEscolhido(app.getPath('userData'))
    if (!cofre) return { ultimo: null, erro: null }
    try {
      if (forcar || !temBackupDeHoje(cofre)) await fazerBackup(cofre)
      backupFalhouEm = null
      return { ultimo: ultimoBackup(cofre), erro: null }
    } catch {
      backupFalhouEm = dataComTracos(new Date())
      return { ultimo: ultimoBackup(cofre), erro: 'Não consegui fazer o backup do cofre.' }
    }
  })().finally(() => {
    emAndamento = null
  })
  return emAndamento
}

// O relógio do Pomodoro vive aqui (no processo principal) para continuar certo com a janela escondida.
// A tela só mostra o estado e pede: Espaço / "Iniciar foco" / "Retomar" (alternar) ou "Voltar ao foco".
// A tarefa que a tela mostra em foco: é nela que o Orbi soma o pomodoro no fim do ciclo.
let tarefaEmFoco: { arquivo: string; titulo: string } | null = null

// Notificação do Windows SEM o som do Windows (`silent`) e, em seguida, o som do Orbi, que a tela
// toca. Com o "Não perturbe" ligado não há som (o visual continua; o Windows decide se mostra).
async function notificarETocar(aviso: Aviso): Promise<void> {
  if (Notification.isSupported()) {
    const notificacao = new Notification({ title: aviso.titulo, body: aviso.texto, silent: true })
    notificacao.on('click', () => mostrarAJanela())
    notificacao.on('failed', (_evento, erro) => console.error('[orbi] notificação falhou:', erro))
    notificacao.show()
    console.log(`[orbi] notificação: ${aviso.titulo}`)
  }
  await tocarSomDoOrbi(aviso.som)
}

// "Silenciar por 1 hora": só vale enquanto o Orbi está aberto (não é gravado em arquivo).
let silenciadoAte: number | null = null

function silenciadoAgora(): number | null {
  if (silenciadoAte !== null && Date.now() >= silenciadoAte) silenciadoAte = null
  return silenciadoAte
}

// O som do Orbi (a tela toca o WAV). Não toca com o "Não perturbar" do Windows ligado, com o
// silêncio de 1 hora ou com o volume em zero. O volume vem das Configurações.
async function tocarSomDoOrbi(nome: NomeDoSom): Promise<void> {
  if (silenciadoAgora() !== null) return
  const volume = lerConfiguracoes(lerCofreEscolhido(app.getPath('userData'))).volume
  if (volume === 0) return
  if (await naoPerturbarLigado()) return
  for (const janela of BrowserWindow.getAllWindows()) {
    if (!janela.isDestroyed()) janela.webContents.send('tocar-som', nome, volume / 100)
  }
}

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

function registrarORelogio(): void {
  const sessoes = new RastreadorDeSessoes()
  const pastaDeDados = app.getPath('userData')
  // O relógio volta de onde parou (foco contando volta pausado; ver pomodoro/guardado.ts).
  const inicial = restaurar(lerRelogioGuardado(pastaDeDados), Date.now())
  let anterior: EstadoDoRelogio | null = inicial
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
      gravarRelogio(pastaDeDados, estado, Date.now())
      if (fechada) void guardarSessao(fechada, true)
      for (const janela of BrowserWindow.getAllWindows()) {
        if (!janela.isDestroyed()) janela.webContents.send('relogio-mudou', estado)
      }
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
  // De 5 em 5 segundos o Orbi marca que está vivo: é daí que o foco recomeça se o app for fechado de repente.
  const batida = setInterval(
    () => gravarRelogio(pastaDeDados, relogio.estadoAtual(), Date.now()),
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
    gravarRelogio(pastaDeDados, relogio.estadoAtual(), Date.now())
    // Foco contando ao sair: a sessão acaba agora (sem backup, a gravação é na hora).
    const fechada = sessoes.encerrar(Date.now())
    if (fechada) void guardarSessao(fechada, false)
  })

  // A tela avisa qual tarefa está em foco (ou null se não há nenhuma).
  ipcMain.handle('tarefa-em-foco', (_evento, tarefa: unknown): void => {
    const t = tarefa as { arquivo?: unknown; titulo?: unknown } | null
    tarefaEmFoco =
      t && nomeDeNotaValido(t.arquivo) && typeof t.titulo === 'string'
        ? { arquivo: t.arquivo, titulo: t.titulo }
        : null
  })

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
    alternarORelogio: () => relogio.agir('alternar')
  })
}

// Lembretes de horário fixo (almoço, lanche): avisam na hora, sem esperar a pausa do Pomodoro.
// Aparecem na janela com Feito e Adiar 10 min; o Windows mostra a notificação (sem som do Windows).
function registrarOsLembretesFixos(): void {
  const fixos = new ControleDeFixos()
  const fimDoDia = new ControleDoFimDoDia()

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
        void notificarETocar({
          titulo: lembrete.titulo,
          texto: `São ${lembrete.hora}.`,
          som: 'lembrete'
        })
      }
      if (novos.length > 0) mudou = true
    }
    if (mudou) avisarATela()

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
  ipcMain.handle(
    'lembrete-responder',
    async (_evento, id: unknown, resposta: unknown): Promise<LembreteAtivo[]> => {
      if (typeof id === 'string' && (resposta === 'feito' || resposta === 'adiar')) {
        const resultado = fixos.responder(id, resposta, new Date())
        const cofre = lerCofreEscolhido(app.getPath('userData'))
        if (resultado?.resultado === 'feito' && cofre) {
          await executarBackup(false)
          registrarLembreteFeito(cofre, resultado.titulo)
        }
        avisarATela()
      }
      return fixos.ativos()
    }
  )
}
