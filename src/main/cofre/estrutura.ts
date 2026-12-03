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

// O modelo que o primeiro uso criava antes dos lembretes recorrentes (fatia 5). Fica aqui só para
// reconhecer um arquivo que ainda está exatamente assim e atualizá-lo sem risco.
export const MODELO_ANTIGO_DOS_LEMBRETES = `# Lembretes

<!-- Exemplos. Edite ou apague. -->
- Beber um copo de água
- Levantar e alongar
`

// Uma linha por lembrete. Recorrentes ("a cada N min") esperam a próxima pausa do Pomodoro; os de
// horário fixo ("às HH:MM") avisam na hora. A janela limita as horas em que o lembrete vale.
export const MODELO_DOS_LEMBRETES = `# Lembretes

Uma linha por lembrete, com partes separadas por "|".
Recorrentes ("a cada 60 min") esperam a próxima pausa do Pomodoro e aparecem nela.
Os de horário fixo ("às 12:00") avisam na hora. A janela (09:00-18:00) limita quando valem.

- Beber água | a cada 60 min | 09:00-18:00
- Alongar | a cada 90 min | 09:00-18:00

<!-- Exemplos de horário fixo. Tire os comentários para usar.
- Almoço | às 12:00
- Lanche | às 15:30
-->
`

const LEMBRETES = MODELO_DOS_LEMBRETES

const CONFIGURACOES = `---
foco_minutos: 25
pausa_minutos: 5
pausa_longa_minutos: 15
voltas_ate_pausa_longa: 4
pausa_longa_ligada: false
rotina_minutos: 15
lanche_minutos: 15
almoco_minutos: 60
hora_fim_do_dia: "18:00"
volume: 60
familia_de_som: feltro
som_concluir_tarefa: false
som_encerrar_o_dia: false
paleta: a
modo_do_tema: automatico
atalho_de_captura: "Ctrl+Alt+O"
iniciar_com_o_windows: false
recolher_ao_perder_o_foco: true
sempre_por_cima: true
expandir_para: cima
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

const PASTAS = ['Tarefas', 'Rotinas', 'Projetos']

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
