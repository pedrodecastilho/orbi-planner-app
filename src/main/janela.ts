// A janela do Orbi: criar, esconder na bandeja, encolher para a barra compacta e lembrar a posição.
//
//  - O X esconde a janela na bandeja; o relógio continua rodando. Para fechar de verdade: Sair.
//  - A janela não tem a moldura do Windows: a tela desenha a própria barra de título (arrastar, minimizar,
//    esconder). A barra compacta tem 360 x 56 (a janela cheia, 360 x 560 mais a barra de título). Quem pede é a tela (Ctrl+M, clique
//    na barra, 1 s sem foco); aqui só mudamos o tamanho e avisamos a tela do modo atual.

import { BrowserWindow, app, screen, shell, systemPreferences } from 'electron'
import { appendFileSync } from 'node:fs'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { ComandoDaBandeja } from '../shared/bandeja'
import type { DirecaoDaExpansao } from '../shared/configuracoes'
import {
  DURACAO_AO_EXPANDIR,
  DURACAO_AO_RECOLHER,
  gravarPosicao,
  lerPosicao,
  passoDaAnimacao,
  posicaoVisivel,
  tamanhoDiferente,
  yDaBarra,
  yDaJanelaPelaBarra
} from './posicao'

// Tamanhos do design system (size-window-width x size-window-height e size-compact-height).
const LARGURA = 360
const ALTURA_DA_TELA = 560
// A barra de título própria (design system: alvo mínimo de 32 px). Fica FORA dos 560 px da tela.
const ALTURA_DA_BARRA = 32
const ALTURA = ALTURA_DA_TELA + ALTURA_DA_BARRA
const ALTURA_COMPACTA = 56

export interface OpcoesDaJanela {
  /** A janela fica por cima das outras. */
  semprePorCima: boolean
  /** Para onde ela cresce ao expandir: a borda do outro lado fica parada. */
  expandirPara: DirecaoDaExpansao
}

let janela: BrowserWindow | null = null
let compacto = false
let saindo = false
let opcoes: OpcoesDaJanela = { semprePorCima: true, expandirPara: 'cima' }
// Ao expandir para cima, a borda de baixo onde a barra estava (para voltar ao mesmo lugar ao recolher,
// mesmo se a janela cheia teve de ser empurrada para caber na tela).
let bordaDeBaixoDaBarra: number | null = null

export function estaCompacto(): boolean {
  return compacto
}

export function janelaPrincipal(): BrowserWindow | null {
  return janela && !janela.isDestroyed() ? janela : null
}

/** Chamado ao sair de verdade (menu da bandeja, ou o Windows desligando): aí o X não esconde mais. */
export function marcarSaida(): void {
  saindo = true
}

function avisarOModo(): void {
  janelaPrincipal()?.webContents.send('compacto-mudou', compacto)
}

/** Aplica as opções das Configurações (sempre por cima, direção da expansão). */
export function aplicarOpcoesDaJanela(novas: OpcoesDaJanela): void {
  opcoes = novas
  janelaPrincipal()?.setAlwaysOnTop(novas.semprePorCima)
}

// A animação de crescer ou encolher em andamento (null quando a janela está parada).
let animacao: ReturnType<typeof setInterval> | null = null

/** Leva a janela do tamanho e lugar de agora até `destino`, de forma suave (ou de uma vez). */
function animarAte(j: BrowserWindow, destino: Electron.Rectangle): void {
  if (animacao) clearInterval(animacao)
  const origem = j.getBounds()
  // Com "efeitos de animação" desligados no Windows, o tamanho muda de uma vez.
  const semAnimacao = systemPreferences.getAnimationSettings().prefersReducedMotion
  const duracao = destino.height > origem.height ? DURACAO_AO_EXPANDIR : DURACAO_AO_RECOLHER
  const terminar = (): void => {
    animacao = null
    // O Windows às vezes ignora o pedido de tamanho (visto com a janela em segundo plano): confere.
    setTimeout(conferirOTamanho, 50)
  }
  if (semAnimacao) {
    j.setBounds(destino)
    terminar()
    return
  }
  const inicio = Date.now()
  animacao = setInterval(() => {
    const atual = janelaPrincipal()
    if (!atual) {
      if (animacao) clearInterval(animacao)
      animacao = null
      return
    }
    const t = (Date.now() - inicio) / duracao
    atual.setBounds({
      x: passoDaAnimacao(origem.x, destino.x, t),
      y: passoDaAnimacao(origem.y, destino.y, t),
      width: passoDaAnimacao(origem.width, destino.width, t),
      height: passoDaAnimacao(origem.height, destino.height, t)
    })
    if (t >= 1) {
      if (animacao) clearInterval(animacao)
      terminar()
    }
  }, 16)
}

/**
 * Troca entre a janela cheia e a barra compacta, crescendo ou encolhendo com animação. Expandindo
 * "para baixo", o canto de cima não muda; "para cima", a borda de baixo não muda (a janela não sai
 * da tela por cima). A tela é avisada no começo: ela já desenha o novo modo enquanto a janela anda.
 */
export function definirCompacto(ligado: boolean): void {
  const j = janelaPrincipal()
  if (!j || compacto === ligado) return
  compacto = ligado
  const antes = j.getBounds()
  // Sem a moldura do Windows, o tamanho da janela é o do conteúdo.
  const altura = ligado ? ALTURA_COMPACTA : ALTURA
  let y = antes.y
  if (opcoes.expandirPara === 'cima') {
    const borda =
      ligado && bordaDeBaixoDaBarra !== null ? bordaDeBaixoDaBarra : antes.y + antes.height
    if (!ligado) bordaDeBaixoDaBarra = borda
    else bordaDeBaixoDaBarra = null
    const topoDaTela = screen.getDisplayMatching(antes).workArea.y
    y = Math.max(topoDaTela, borda - altura)
  } else {
    bordaDeBaixoDaBarra = null
  }
  avisarOModo()
  animarAte(j, { x: antes.x, y, width: LARGURA, height: altura })
}

/**
 * Garante que a janela tem o tamanho do modo atual (barra compacta ou janela cheia). Se não tem,
 * corrige mantendo a borda que não se mexe e anota uma linha em janela.log (pasta de dados do app)
 * para descobrirmos o que causou.
 */
function conferirOTamanho(): void {
  const j = janelaPrincipal()
  if (animacao) return // a animação termina e confere
  if (!j || !j.isVisible() || j.isMinimized() || j.isMaximized() || j.isFullScreen()) return
  const [largura, altura] = j.getContentSize()
  const esperado = { largura: LARGURA, altura: compacto ? ALTURA_COMPACTA : ALTURA }
  if (!tamanhoDiferente({ largura, altura }, esperado)) return
  const antes = j.getBounds()
  j.setContentSize(esperado.largura, esperado.altura)
  const depois = j.getBounds()
  if (opcoes.expandirPara === 'cima') {
    j.setPosition(antes.x, antes.y + antes.height - depois.height)
  }
  try {
    appendFileSync(
      join(app.getPath('userData'), 'janela.log'),
      `${new Date().toISOString()} tamanho corrigido: era ${largura}x${altura}, devia ser ${esperado.largura}x${esperado.altura} (${compacto ? 'compacta' : 'cheia'})\n`
    )
  } catch {
    // o registro é só para diagnóstico: se não der para gravar, segue sem ele
  }
}

/** Mostra a janela (por padrão, já na versão cheia) e traz para a frente. */
export function mostrarAJanela(expandir = true): void {
  const j = janelaPrincipal()
  if (!j) return
  if (expandir) definirCompacto(false)
  if (j.isMinimized()) j.restore()
  j.show()
  j.focus()
}

export function esconderAJanela(): void {
  janelaPrincipal()?.hide()
}

/** Clique na bandeja: esconde se está à vista, mostra se não. */
export function alternarAJanela(): void {
  const j = janelaPrincipal()
  if (!j) return
  if (j.isVisible() && !j.isMinimized() && j.isFocused()) esconderAJanela()
  else mostrarAJanela()
}

export function enviarComando(comando: ComandoDaBandeja): void {
  mostrarAJanela()
  janelaPrincipal()?.webContents.send('comando-da-bandeja', comando)
}

export function criarJanela(inicio: { recolhida: boolean } & OpcoesDaJanela): void {
  opcoes = { semprePorCima: inicio.semprePorCima, expandirPara: inicio.expandirPara }
  const pastaDeDados = app.getPath('userData')
  const guardada = lerPosicao(pastaDeDados)
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  // A posição guardada é a da barra compacta; a janela cheia, ao expandir para cima, começa mais alto.
  const altura = inicio.recolhida ? ALTURA_COMPACTA : ALTURA
  const candidata = guardada && {
    x: guardada.x,
    y: yDaJanelaPelaBarra(guardada.y, altura, ALTURA_COMPACTA, opcoes.expandirPara)
  }
  const posicao =
    candidata && posicaoVisivel(candidata, LARGURA, altura, areas) ? candidata : undefined

  compacto = inicio.recolhida
  janela = new BrowserWindow({
    width: LARGURA,
    height: inicio.recolhida ? ALTURA_COMPACTA : ALTURA,
    ...posicao,
    // Sem a moldura do Windows (frame: false): o tamanho é o da janela toda.
    frame: false,
    useContentSize: true,
    title: 'Orbi',
    show: false, // só mostra quando a tela estiver pronta, para não piscar em branco
    autoHideMenuBar: true,
    icon,
    alwaysOnTop: opcoes.semprePorCima,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // A tela roda isolada do Node.js: só enxerga o que a ponte (preload) expõe.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      // Os sons do Pomodoro tocam sem você ter clicado em nada (é o relógio que pede).
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  const esta = janela

  // Aberto pelo Windows ao ligar o computador: aparece recolhido, sem tomar o foco.
  esta.on('ready-to-show', () => (inicio.recolhida ? esta.showInactive() : esta.show()))

  // Ao voltar para a janela, confere se ela ainda tem o tamanho do modo atual.
  esta.on('show', conferirOTamanho)
  esta.on('restore', conferirOTamanho)
  esta.on('focus', conferirOTamanho)

  // O X só esconde: o relógio e os lembretes continuam. Sair de verdade é pelo menu da bandeja.
  esta.on('close', (evento) => {
    if (saindo) return
    evento.preventDefault()
    esta.hide()
  })

  // Lembra onde você deixou a janela (depois que parar de arrastar).
  let esperando: ReturnType<typeof setTimeout> | undefined
  esta.on('move', () => {
    clearTimeout(esperando)
    esperando = setTimeout(() => {
      if (esta.isDestroyed() || esta.isMinimized()) return
      const [x, y] = esta.getPosition()
      const alturaDoConteudo = esta.getContentBounds().height
      gravarPosicao(pastaDeDados, {
        x,
        y: yDaBarra(y, alturaDoConteudo, ALTURA_COMPACTA, opcoes.expandirPara)
      })
    }, 500)
  })
  esta.on('closed', () => {
    clearTimeout(esperando)
    janela = null
  })

  // Links externos abrem no navegador, nunca dentro do Orbi.
  esta.webContents.setWindowOpenHandler((detalhes) => {
    shell.openExternal(detalhes.url)
    return { action: 'deny' }
  })

  // Em desenvolvimento a tela vem do servidor do electron-vite (recarrega ao salvar);
  // no app empacotado vem do arquivo.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    esta.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    esta.loadFile(join(__dirname, '../renderer/index.html'))
  }
}
