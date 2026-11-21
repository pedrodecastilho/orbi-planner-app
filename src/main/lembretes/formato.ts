// Lembretes.md: uma linha por lembrete, com partes separadas por "|".
//
//   - Beber água | a cada 60 min | 09:00-18:00     recorrente: espera a próxima pausa do Pomodoro
//   - Alongar | a cada 90 min | 09:00-18:00
//   - Almoço | às 12:00                            horário fixo: avisa na hora
//   - Lanche | às 15:30
//
// A janela (09:00-18:00) limita as horas em que o lembrete vale. Sem janela, vale o dia todo.
// Aqui só LEMOS o arquivo. Linha que não dá para entender é ignorada (o resto continua valendo).

import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { semAcento } from '../../shared/lembretes'
import { NOME_DA_PASTA } from '../cofre/estrutura'
import { MODELO_ANTIGO_DOS_LEMBRETES, MODELO_DOS_LEMBRETES } from '../cofre/estrutura'

export const ARQUIVO_DOS_LEMBRETES = 'Lembretes.md'
const MAXIMO_DE_LEMBRETES = 30

/** Horas em minutos desde a meia-noite: 09:00 é 540. */
export interface Janela {
  inicioMin: number
  fimMin: number
}

export type Lembrete =
  | { tipo: 'recorrente'; titulo: string; cadaMin: number; janela: Janela }
  | { tipo: 'fixo'; titulo: string; horaMin: number }

const DIA_TODO: Janela = { inicioMin: 0, fimMin: 24 * 60 }

/** "09:00", "9h", "15h30" viram minutos desde a meia-noite; null se não for uma hora de verdade. */
export function lerHora(texto: string): number | null {
  const m = /^(\d{1,2})(?:[:h](\d{2})?)?$/.exec(texto.trim())
  if (!m) return null
  const horas = Number(m[1])
  const minutos = m[2] === undefined ? 0 : Number(m[2])
  return horas < 24 && minutos < 60 ? horas * 60 + minutos : null
}

function lerJanela(texto: string): Janela | null {
  const partes = texto.split(/\s*[-–—]\s*/)
  if (partes.length !== 2) return null
  const inicioMin = lerHora(partes[0])
  const fimMin = lerHora(partes[1])
  if (inicioMin === null || fimMin === null || inicioMin >= fimMin) return null
  return { inicioMin, fimMin }
}

/** "a cada 60 min", "a cada 1 h", "a cada 90 minutos" -> minutos; null se não for isso. */
function lerIntervalo(texto: string): number | null {
  const m = /^a\s+cada\s+(\d+)\s*(min|minutos?|h|horas?)$/.exec(semAcento(texto).trim())
  if (!m) return null
  const quantidade = Number(m[1])
  const minutos = m[2].startsWith('h') ? quantidade * 60 : quantidade
  return minutos >= 1 && minutos <= 24 * 60 ? minutos : null
}

/** "às 12:00", "as 12h", "às 15h30" -> minutos desde a meia-noite; null se não for isso. */
function lerHoraFixa(texto: string): number | null {
  const m = /^as\s+(.+)$/.exec(semAcento(texto).trim())
  return m ? lerHora(m[1]) : null
}

/** Os lembretes do texto de um Lembretes.md, na ordem. Ignora comentários, títulos e linhas inválidas. */
export function lerLembretesDoTexto(texto: string): Lembrete[] {
  const semComentarios = texto.replace(/<!--[\s\S]*?-->/g, '')
  const lembretes: Lembrete[] = []
  const vistos = new Set<string>()

  for (const linha of semComentarios.split(/\r?\n/)) {
    const m = /^\s*[-*+]\s+(\S.*?)\s*$/.exec(linha)
    if (!m) continue
    const [titulo, ...resto] = m[1].split('|').map((parte) => parte.trim())
    if (titulo === '' || resto.length === 0) continue
    const chave = titulo.toLowerCase()
    if (vistos.has(chave)) continue

    let cadaMin: number | null = null
    let horaMin: number | null = null
    let janela: Janela | null = null
    let invalida = false
    for (const parte of resto) {
      const intervalo = lerIntervalo(parte)
      const hora = lerHoraFixa(parte)
      const j = lerJanela(parte)
      if (intervalo !== null) cadaMin = intervalo
      else if (hora !== null) horaMin = hora
      else if (j !== null) janela = j
      else if (parte !== '') invalida = true
    }
    if (invalida) continue

    if (cadaMin !== null) {
      lembretes.push({ tipo: 'recorrente', titulo, cadaMin, janela: janela ?? DIA_TODO })
    } else if (horaMin !== null) {
      lembretes.push({ tipo: 'fixo', titulo, horaMin })
    } else {
      continue
    }
    vistos.add(chave)
    if (lembretes.length >= MAXIMO_DE_LEMBRETES) break
  }
  return lembretes
}

/** Os lembretes do cofre; sem arquivo (ou ilegível), nenhum. */
export function lerLembretesDoCofre(pastaDoCofre: string): Lembrete[] {
  const arquivo = join(pastaDoCofre, NOME_DA_PASTA, ARQUIVO_DOS_LEMBRETES)
  if (!existsSync(arquivo)) return []
  try {
    return lerLembretesDoTexto(readFileSync(arquivo, 'utf8'))
  } catch {
    return []
  }
}

/**
 * O primeiro uso (fatia 1) criou um Lembretes.md com dois exemplos soltos, sem frequência, que o
 * Orbi não entende. Se o arquivo ainda está EXATAMENTE como o Orbi o criou, troca pelo modelo novo.
 * Se você mexeu em qualquer coisa, não encosta. Devolve se trocou.
 */
export function atualizarModeloAntigoDosLembretes(pastaDoCofre: string): boolean {
  const arquivo = join(pastaDoCofre, NOME_DA_PASTA, ARQUIVO_DOS_LEMBRETES)
  if (!existsSync(arquivo)) return false
  try {
    const atual = readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n')
    if (atual !== MODELO_ANTIGO_DOS_LEMBRETES) return false
    writeFileSync(arquivo, MODELO_DOS_LEMBRETES, 'utf8')
    return true
  } catch {
    return false
  }
}
