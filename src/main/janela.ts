// A janela do Orbi: criar, esconder na bandeja, encolher para a barra compacta e lembrar a posição.
//
//  - O X esconde a janela na bandeja; o relógio continua rodando. Para fechar de verdade: Sair.
//  - A barra compacta tem 360 x 56 (a janela cheia, 360 x 560). Quem pede é a tela (Ctrl+M, clique
//    na barra, 1 s sem foco); aqui só mudamos o tamanho e avisamos a tela do modo atual.

import { BrowserWindow, app, screen, shell } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { ComandoDaBandeja } from '../shared/bandeja'
import { gravarPosicao, lerPosicao, posicaoVisivel } from './posicao'

// Tamanhos do design system (size-window-width x size-window-height e size-compact-height).
const LARGURA = 360
const ALTURA = 560
const ALTURA_COMPACTA = 56

let janela: BrowserWindow | null = null
let compacto = false
let saindo = false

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

/** Troca entre a janela cheia e a barra compacta. A posição (canto de cima) não muda. */
export function definirCompacto(ligado: boolean): void {
  const j = janelaPrincipal()
  if (!j || compacto === ligado) return
  compacto = ligado
  j.setContentSize(LARGURA, ligado ? ALTURA_COMPACTA : ALTURA)
  avisarOModo()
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

export function criarJanela(opcoes: { recolhida: boolean }): void {
  const pastaDeDados = app.getPath('userData')
  const guardada = lerPosicao(pastaDeDados)
  const areas = screen.getAllDisplays().map((d) => d.workArea)
  const posicao =
    guardada && posicaoVisivel(guardada, LARGURA, ALTURA, areas) ? guardada : undefined

  compacto = opcoes.recolhida
  janela = new BrowserWindow({
    width: LARGURA,
    height: opcoes.recolhida ? ALTURA_COMPACTA : ALTURA,
    ...posicao,
    // 360 x 560 é o tamanho da ÁREA DA TELA (como no design system), sem contar a barra do Windows.
    useContentSize: true,
    title: 'Orbi',
    show: false, // só mostra quando a tela estiver pronta, para não piscar em branco
    autoHideMenuBar: true,
    icon,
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
  esta.on('ready-to-show', () => (opcoes.recolhida ? esta.showInactive() : esta.show()))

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
      gravarPosicao(pastaDeDados, { x, y })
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
