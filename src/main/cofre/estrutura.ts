// Criar a pasta Orbi dentro do cofre.
//
// Regra de ouro: NUNCA sobrescrever. Se um arquivo já existe (talvez você o editou no Obsidian),
// ele fica exatamente como está. Só criamos o que falta.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ResultadoDaPreparacao } from '../../shared/tipos'

export const NOME_DA_PASTA = 'Orbi'

// Os textos abaixo são só um ponto de partida. O formato final de cada arquivo é definido
// nas fatias que passam a ler cada um (Rotina na 3, Lembretes na 5, Configurações na 7).

const ROTINA = `# Rotina

Os itens daqui entram na frente da fila nos dias em que valem. Um por linha.
Os títulos dizem a frequência: "Diária", "Semanal · sexta" (ou "segunda e quarta", "dias úteis")
e "Mensal · dia 1" (ou "último dia"). Itens sem título contam como diários.

<!-- Exemplos. Edite ou apague. -->
## Diária
- [ ] Ler e-mails da manhã
- [ ] Revisar a agenda do dia
`

const LEMBRETES = `# Lembretes

<!-- Exemplos. Edite ou apague. -->
- Beber um copo de água
- Levantar e alongar
`

const CONFIGURACOES = `---
foco_minutos: 25
pausa_minutos: 5
pausa_longa_minutos: 15
voltas_ate_pausa_longa: 4
---

# Configurações

Estes valores são lidos pelo Orbi. Você pode mudá-los aqui ou na tela de Configurações.
`

/** Arquivos criados dentro de Orbi/, com o texto inicial de cada um. */
const ARQUIVOS: Array<[nome: string, texto: string]> = [
  ['Rotina.md', ROTINA],
  ['Lembretes.md', LEMBRETES],
  ['Configuracoes.md', CONFIGURACOES]
]

const PASTAS = ['Tarefas', 'Rotinas']

/** Cria Orbi/ (com Rotina.md, Lembretes.md, Configuracoes.md e Tarefas/) dentro do cofre. */
export function prepararCofre(pastaDoCofre: string): ResultadoDaPreparacao {
  const pastaOrbi = join(pastaDoCofre, NOME_DA_PASTA)
  const criados: string[] = []
  const jaExistiam: string[] = []

  // Cria a pasta do cofre também, se ainda não existir (útil para a pasta de teste).
  mkdirSync(pastaOrbi, { recursive: true })

  for (const [nome, texto] of ARQUIVOS) {
    const caminho = join(pastaOrbi, nome)
    if (existsSync(caminho)) {
      jaExistiam.push(nome)
    } else {
      // flag 'wx': falha se o arquivo existir, como segunda proteção contra sobrescrever.
      writeFileSync(caminho, texto, { encoding: 'utf8', flag: 'wx' })
      criados.push(nome)
    }
  }

  for (const nome of PASTAS) {
    const caminho = join(pastaOrbi, nome)
    if (existsSync(caminho)) {
      jaExistiam.push(`${nome}/`)
    } else {
      mkdirSync(caminho)
      criados.push(`${nome}/`)
    }
  }

  return { pastaOrbi, criados, jaExistiam }
}

/** A pasta Orbi já foi criada neste cofre? */
export function cofreEstaPronto(pastaDoCofre: string): boolean {
  return existsSync(join(pastaDoCofre, NOME_DA_PASTA, 'Configuracoes.md'))
}
