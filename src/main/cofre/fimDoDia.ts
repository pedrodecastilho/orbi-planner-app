// Encerrar dias que ficaram abertos: se você esqueceu de encerrar ontem, na próxima abertura o Orbi
// grava o Diário daquele dia sozinho (`encerrado: automatico`). Tem de rodar ANTES de a rotina do novo
// dia reiniciar as notas, senão as tarefas da rotina de ontem já teriam voltado a pendente.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gravarFimDoDia, diarioEncerrado, PASTA_DO_DIARIO, caminhoDoDiario } from './diario'
import { NOME_DA_PASTA } from './estrutura'
import { calcularResumo, lerConcluidaEm } from './resumo'
import { caminhoCompleto } from './caminhos'
import { lerTarefas } from './tarefas'

const DIARIO = /^(\d{4}-\d{2}-\d{2})\.md$/

/** Os dias antes de `hoje` que tiveram atividade e ainda não foram encerrados, do mais antigo ao mais novo. */
export function diasParaEncerrar(pastaDoCofre: string, hoje: string): string[] {
  const dias = new Set<string>()

  // Dias em que o Orbi concluiu alguma tarefa.
  for (const t of lerTarefas(pastaDoCofre).tarefas) {
    if (t.status !== 'concluida') continue
    try {
      const quando = lerConcluidaEm(readFileSync(caminhoCompleto(pastaDoCofre, t.arquivo), 'utf8'))
      if (quando) dias.add(quando.slice(0, 10))
    } catch {
      // nota ilegível: ignora
    }
  }
  // Dias que já têm Diário (pomodoros, lembretes feitos).
  const pasta = join(pastaDoCofre, NOME_DA_PASTA, PASTA_DO_DIARIO)
  if (existsSync(pasta)) {
    for (const nome of readdirSync(pasta)) {
      const m = DIARIO.exec(nome)
      if (m) dias.add(m[1])
    }
  }

  return [...dias]
    .filter((dia) => dia < hoje)
    .filter((dia) => !diaJaEncerrado(pastaDoCofre, dia))
    .sort()
}

/** O Diário desse dia existe e já foi encerrado? */
export function diaJaEncerrado(pastaDoCofre: string, dia: string): boolean {
  try {
    const arquivo = caminhoDoDiario(pastaDoCofre, dia)
    return existsSync(arquivo) && diarioEncerrado(readFileSync(arquivo, 'utf8'))
  } catch {
    return false
  }
}

/** Grava o fim de cada dia da lista como "automático". Devolve os dias que gravou. */
export function encerrarAutomaticamente(pastaDoCofre: string, dias: string[]): string[] {
  const gravados: string[] = []
  for (const dia of dias) {
    if (gravarFimDoDia(pastaDoCofre, calcularResumo(pastaDoCofre, dia), 'automatico')) {
      gravados.push(dia)
    }
  }
  return gravados
}
