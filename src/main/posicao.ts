// Lembrar onde você deixou a janela. A posição fica num arquivo da pasta de dados do app
// (janela.json), fora do cofre. Só a posição: o tamanho é sempre o do design (360 x 592 com a barra de título, ou a barra compacta).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Posicao {
  x: number
  y: number
}

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** A posição lida do arquivo, ou null se não há ou está estranha. */
export function lerPosicao(pastaDeDados: string): Posicao | null {
  const arquivo = join(pastaDeDados, 'janela.json')
  if (!existsSync(arquivo)) return null
  try {
    const lido: unknown = JSON.parse(readFileSync(arquivo, 'utf8'))
    const p = lido as { x?: unknown; y?: unknown } | null
    return p && Number.isInteger(p.x) && Number.isInteger(p.y)
      ? { x: p.x as number, y: p.y as number }
      : null
  } catch {
    return null
  }
}

export function gravarPosicao(pastaDeDados: string, posicao: Posicao): void {
  try {
    mkdirSync(pastaDeDados, { recursive: true })
    writeFileSync(join(pastaDeDados, 'janela.json'), JSON.stringify(posicao), 'utf8')
  } catch {
    // não conseguir lembrar a posição não atrapalha nada
  }
}

/**
 * A posição só vale se a janela (largura x altura) ainda aparece numa tela: o monitor onde ela
 * estava pode ter sido desligado. Exige que pelo menos 100 x 40 pixels da janela estejam à vista.
 */
export function posicaoVisivel(
  posicao: Posicao,
  largura: number,
  altura: number,
  areas: Area[]
): boolean {
  return areas.some((a) => {
    const w = Math.min(posicao.x + largura, a.x + a.width) - Math.max(posicao.x, a.x)
    const h = Math.min(posicao.y + altura, a.y + a.height) - Math.max(posicao.y, a.y)
    return w >= 100 && h >= 40
  })
}

/**
 * A posição que guardamos é a da BARRA compacta (o canto de cima dela). Quando a janela cresce para
 * cima, a borda de baixo é a que fica parada, então o canto de cima da janela cheia está mais alto.
 */
export function yDaBarra(
  yDaJanela: number,
  alturaDaJanela: number,
  alturaDaBarra: number,
  direcao: 'cima' | 'baixo'
): number {
  return direcao === 'cima' ? yDaJanela + alturaDaJanela - alturaDaBarra : yDaJanela
}

/** O contrário de `yDaBarra`: onde fica o canto de cima de uma janela de certa altura. */
export function yDaJanelaPelaBarra(
  yDaBarra: number,
  alturaDaJanela: number,
  alturaDaBarra: number,
  direcao: 'cima' | 'baixo'
): number {
  return direcao === 'cima' ? yDaBarra + alturaDaBarra - alturaDaJanela : yDaBarra
}

/**
 * O tamanho do conteúdo da janela difere do esperado? Uma diferença de 1 px é arredondamento da
 * escala do Windows (125%, 150%), não um erro.
 */
export function tamanhoDiferente(
  real: { largura: number; altura: number },
  esperado: { largura: number; altura: number }
): boolean {
  return (
    Math.abs(real.largura - esperado.largura) > 1 || Math.abs(real.altura - esperado.altura) > 1
  )
}

/** Duração (ms) de crescer ou encolher a janela: entrar 300 e sair 200, como no design system. */
export const DURACAO_AO_EXPANDIR = 300
export const DURACAO_AO_RECOLHER = 200

/**
 * Onde está um valor (posição ou altura) no instante `t` (0 a 1) de uma animação que sai de `origem`
 * e chega em `destino`, começando rápido e assentando no fim (ease-out). Nunca passa do destino.
 */
export function passoDaAnimacao(origem: number, destino: number, t: number): number {
  const p = Math.min(1, Math.max(0, t))
  const suave = 1 - Math.pow(1 - p, 3)
  return Math.round(origem + (destino - origem) * suave)
}

/** A versão mínima da barra compacta: só o anel, numa janela quadrada. */
export const LADO_DA_MINIMA = 48

interface Retangulo {
  x: number
  y: number
  width: number
  height: number
}

/** Onde fica a janela mínima quando a barra encolhe: o canto esquerdo não muda e o centro na vertical também. */
export function minimaDaBarra(barra: Retangulo): Retangulo {
  return {
    x: barra.x,
    y: barra.y + Math.round((barra.height - LADO_DA_MINIMA) / 2),
    width: LADO_DA_MINIMA,
    height: LADO_DA_MINIMA
  }
}

/** O contrário de `minimaDaBarra`: onde fica a barra (de certo tamanho) quando a mínima abre. */
export function barraDaMinima(minima: Retangulo, largura: number, altura: number): Retangulo {
  return {
    x: minima.x,
    y: minima.y - Math.round((altura - minima.height) / 2),
    width: largura,
    height: altura
  }
}

/** O ponto (o cursor) está dentro da janela, com uma folga em volta? */
export function pontoNaJanela(
  ponto: { x: number; y: number },
  janela: Retangulo,
  folga = 0
): boolean {
  return (
    ponto.x >= janela.x - folga &&
    ponto.x <= janela.x + janela.width + folga &&
    ponto.y >= janela.y - folga &&
    ponto.y <= janela.y + janela.height + folga
  )
}
