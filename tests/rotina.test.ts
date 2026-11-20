import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Tarefa } from '../src/shared/tipos'
import { prepararCofre } from '../src/main/cofre/estrutura'
import {
  lerItensDaRotina,
  planejarRotina,
  prepararRotinaDoDia,
  rotinaPrecisaDeTrabalho
} from '../src/main/cofre/rotina'
import { lerTarefas, montarFilaDeFoco, ordenarFila } from '../src/main/cofre/tarefas'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'

const texto = (...linhas: string[]): string => linhas.join('\n')

describe('lerItensDaRotina', () => {
  it('lê os itens de uma lista, com ou sem caixa de seleção', () => {
    expect(
      lerItensDaRotina(
        texto(
          '# Rotina',
          '',
          '- [ ] Ler e-mails',
          '- [x] Revisar agenda',
          '- Responder Teams',
          '* Terminar relatório'
        )
      )
    ).toEqual(['Ler e-mails', 'Revisar agenda', 'Responder Teams', 'Terminar relatório'])
  })

  it('ignora títulos, texto solto e comentários', () => {
    expect(
      lerItensDaRotina(
        texto(
          '# Rotina',
          'Os itens daqui entram na frente da fila.',
          '<!-- Exemplos. Edite ou apague. -->',
          '<!-- - [ ] Item comentado -->',
          '- [ ] Item de verdade'
        )
      )
    ).toEqual(['Item de verdade'])
  })

  it('ignora comentário de várias linhas', () => {
    expect(lerItensDaRotina(texto('<!--', '- [ ] escondido', '-->', '- [ ] visível'))).toEqual([
      'visível'
    ])
  })

  it('aceita quebras de linha do Windows e itens recuados', () => {
    expect(lerItensDaRotina(['- [ ] A', '  - [ ] B'].join('\r\n'))).toEqual(['A', 'B'])
  })

  it('tira itens repetidos e vazios', () => {
    expect(lerItensDaRotina(texto('- [ ] A', '- [ ] a', '- [ ] ', '-', '- [ ] B'))).toEqual([
      'A',
      'B'
    ])
  })

  it('arquivo sem itens dá lista vazia', () => {
    expect(lerItensDaRotina('')).toEqual([])
    expect(lerItensDaRotina('só texto')).toEqual([])
  })
})

function tarefa(arquivo: string, rotina: Tarefa['rotina'], parcial: Partial<Tarefa> = {}): Tarefa {
  return {
    id: 't-1',
    titulo: arquivo.replace('.md', ''),
    arquivo,
    status: 'pendente',
    prioridade: null,
    prazo: null,
    projeto: null,
    pomodoros: 0,
    adiadaAte: null,
    rotina,
    ...parcial
  }
}

describe('planejarRotina', () => {
  const hoje = '2026-11-20'

  it('cria uma nota para cada item que ainda não tem', () => {
    expect(planejarRotina(['A', 'B'], [], hoje)).toEqual([
      { tipo: 'criar', item: 'A', ordem: 0, arquivo: 'A.md' },
      { tipo: 'criar', item: 'B', ordem: 1, arquivo: 'B.md' }
    ])
  })

  it('não repete o trabalho: nota de hoje com a ordem certa não gera ação', () => {
    const feitas = [tarefa('A.md', { item: 'A', data: hoje, ordem: 0 })]
    expect(planejarRotina(['A'], feitas, hoje)).toEqual([])
  })

  it('reinicia a nota de um dia anterior', () => {
    const ontem = [
      tarefa('A.md', { item: 'A', data: '2026-11-19', ordem: 0 }, { status: 'concluida' })
    ]
    expect(planejarRotina(['A'], ontem, hoje)).toEqual([
      { tipo: 'reiniciar', arquivo: 'A.md', item: 'A', ordem: 0 }
    ])
  })

  it('só reordena quando a ordem do Rotina.md mudou no meio do dia', () => {
    const t = [tarefa('A.md', { item: 'A', data: hoje, ordem: 0 })]
    expect(planejarRotina(['B', 'A'], t, hoje)).toEqual([
      { tipo: 'criar', item: 'B', ordem: 0, arquivo: 'B.md' },
      { tipo: 'reordenar', arquivo: 'A.md', ordem: 1 }
    ])
  })

  it('o item que saiu do Rotina.md vira tarefa comum', () => {
    const t = [tarefa('Velho.md', { item: 'Velho', data: hoje, ordem: 0 })]
    expect(planejarRotina([], t, hoje)).toEqual([{ tipo: 'converter', arquivo: 'Velho.md' }])
  })

  it('reconhece o item mesmo com maiúsculas diferentes', () => {
    const t = [tarefa('Ler e-mails.md', { item: 'Ler E-mails', data: hoje, ordem: 0 })]
    expect(planejarRotina(['ler e-mails'], t, hoje)).toEqual([])
  })

  it('nome já usado por uma tarefa comum: a nota da rotina leva "(rotina)"', () => {
    const comum = [tarefa('Ler e-mails.md', null)]
    expect(planejarRotina(['Ler e-mails'], comum, hoje)).toEqual([
      { tipo: 'criar', item: 'Ler e-mails', ordem: 0, arquivo: 'Ler e-mails (rotina).md' }
    ])
  })

  it('item com caracteres proibidos no nome do arquivo', () => {
    expect(planejarRotina(['Enviar: relatório?'], [], hoje)[0]).toMatchObject({
      arquivo: 'Enviar relatório.md'
    })
  })
})

describe('ordenarFila com a rotina', () => {
  it('a rotina vem na frente, na ordem do Rotina.md, antes das outras', () => {
    const fila = ordenarFila([
      tarefa('Urgente.md', null, { prioridade: 'alta' }),
      tarefa('R2.md', { item: 'R2', data: '2026-11-20', ordem: 1 }),
      tarefa('Fazendo.md', null, { status: 'fazendo' }),
      tarefa('R1.md', { item: 'R1', data: '2026-11-20', ordem: 0 })
    ])
    expect(fila.map((t) => t.arquivo)).toEqual(['R1.md', 'R2.md', 'Fazendo.md', 'Urgente.md'])
  })
})

describe('prepararRotinaDoDia (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  const dia1 = new Date(2026, 10, 20, 9, 0, 0)
  const dia2 = new Date(2026, 10, 21, 9, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-rotina-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('# Rotina', '- [ ] Ler e-mails', '- [ ] Revisar agenda', '- [ ] Responder Teams')
    )
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('na primeira abertura cria uma nota por item, com id e campos da rotina', () => {
    expect(prepararRotinaDoDia(cofre, dia1)).toEqual({ criadas: 3, reiniciadas: 0, convertidas: 0 })
    expect(readdirSync(pasta).sort()).toEqual([
      'Ler e-mails.md',
      'Responder Teams.md',
      'Revisar agenda.md'
    ])
    const nota = readFileSync(join(pasta, 'Ler e-mails.md'), 'utf8')
    expect(nota).toBe(
      texto(
        '---',
        'id: t-20261120-001',
        'status: pendente',
        'pomodoros: 0',
        'rotina: "Ler e-mails"',
        'rotina_data: 2026-11-20',
        'rotina_ordem: 0',
        '---',
        ''
      )
    )
  })

  it('é idempotente: rodar de novo no mesmo dia não muda nada', () => {
    prepararRotinaDoDia(cofre, dia1)
    const antes = readFileSync(join(pasta, 'Revisar agenda.md'), 'utf8')
    expect(prepararRotinaDoDia(cofre, dia1)).toEqual({ criadas: 0, reiniciadas: 0, convertidas: 0 })
    expect(readFileSync(join(pasta, 'Revisar agenda.md'), 'utf8')).toBe(antes)
    expect(rotinaPrecisaDeTrabalho(cofre, '2026-11-20')).toBe(false)
  })

  it('a rotina fica na frente da fila e mostra "1 de 3"', () => {
    prepararRotinaDoDia(cofre, dia1)
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Ler e-mails')
    expect(fila.proxima?.titulo).toBe('Revisar agenda')
    expect(fila.rotina).toEqual({ posicao: 1, total: 3 })
  })

  it('o contador avança conforme os itens são concluídos', () => {
    prepararRotinaDoDia(cofre, dia1)
    mudarStatusDaTarefa(cofre, 'Ler e-mails.md', 'concluida', dia1)
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Revisar agenda')
    expect(fila.rotina).toEqual({ posicao: 2, total: 3 })
  })

  it('tarefa comum em foco não mostra contador da rotina', () => {
    prepararRotinaDoDia(cofre, dia1)
    for (const a of ['Ler e-mails.md', 'Revisar agenda.md', 'Responder Teams.md']) {
      mudarStatusDaTarefa(cofre, a, 'concluida', dia1)
    }
    writeFileSync(join(pasta, 'Comum.md'), texto('---', 'id: t-9', '---', ''))
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Comum')
    expect(fila.rotina).toBeNull()
  })

  it('no dia seguinte reaproveita a nota: volta a pendente e zera os pomodoros', () => {
    prepararRotinaDoDia(cofre, dia1)
    const caminho = join(pasta, 'Ler e-mails.md')
    writeFileSync(
      caminho,
      readFileSync(caminho, 'utf8')
        .replace('status: pendente', 'status: concluida')
        .replace('pomodoros: 0', 'pomodoros: 3')
        .replace('rotina_ordem: 0', 'rotina_ordem: 0\nadiada_ate: 2026-11-22')
    )

    expect(rotinaPrecisaDeTrabalho(cofre, '2026-11-21')).toBe(true)
    expect(prepararRotinaDoDia(cofre, dia2)).toEqual({ criadas: 0, reiniciadas: 3, convertidas: 0 })

    const nota = readFileSync(caminho, 'utf8')
    expect(nota).toContain('status: pendente')
    expect(nota).toContain('pomodoros: 0')
    expect(nota).toContain('rotina_data: 2026-11-21')
    expect(nota).not.toContain('adiada_ate')
    expect(readdirSync(pasta)).toHaveLength(3) // nenhuma nota nova
  })

  it('preserva as anotações da nota ao reiniciar', () => {
    prepararRotinaDoDia(cofre, dia1)
    const caminho = join(pasta, 'Ler e-mails.md')
    writeFileSync(caminho, readFileSync(caminho, 'utf8') + 'Minhas anotações sobre este item.\n')
    prepararRotinaDoDia(cofre, dia2)
    expect(readFileSync(caminho, 'utf8')).toContain('Minhas anotações sobre este item.')
  })

  it('item que sai do Rotina.md vira tarefa comum', () => {
    prepararRotinaDoDia(cofre, dia1)
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('- [ ] Ler e-mails', '- [ ] Revisar agenda')
    )
    expect(prepararRotinaDoDia(cofre, dia1)).toEqual({ criadas: 0, reiniciadas: 0, convertidas: 1 })
    const nota = readFileSync(join(pasta, 'Responder Teams.md'), 'utf8')
    expect(nota).not.toContain('rotina')
    const { tarefas } = lerTarefas(cofre)
    expect(tarefas.find((t) => t.arquivo === 'Responder Teams.md')?.rotina).toBeNull()
  })

  it('item novo no Rotina.md ganha nota no mesmo dia', () => {
    prepararRotinaDoDia(cofre, dia1)
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('- [ ] Primeiro', '- [ ] Ler e-mails', '- [ ] Revisar agenda', '- [ ] Responder Teams')
    )
    expect(prepararRotinaDoDia(cofre, dia1)).toMatchObject({ criadas: 1 })
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Primeiro') // a ordem do Rotina.md manda
    expect(fila.rotina?.total).toBe(4)
  })

  it('item com aspas e dois-pontos não quebra o YAML', () => {
    writeFileSync(join(cofre, 'Orbi', 'Rotina.md'), texto('- [ ] Dizer "bom dia": time A'))
    prepararRotinaDoDia(cofre, dia1)
    const { tarefas } = lerTarefas(cofre)
    expect(tarefas[0].rotina?.item).toBe('Dizer "bom dia": time A')
  })

  it('sem Rotina.md ou sem itens, não faz nada', () => {
    rmSync(join(cofre, 'Orbi', 'Rotina.md'))
    expect(prepararRotinaDoDia(cofre, dia1)).toEqual({ criadas: 0, reiniciadas: 0, convertidas: 0 })
    expect(readdirSync(pasta)).toEqual([])
  })

  it('não sobrescreve uma tarefa comum com o mesmo nome do item', () => {
    writeFileSync(join(pasta, 'Ler e-mails.md'), 'MINHA NOTA')
    prepararRotinaDoDia(cofre, dia1)
    expect(readFileSync(join(pasta, 'Ler e-mails.md'), 'utf8')).toBe('MINHA NOTA')
    expect(readdirSync(pasta)).toContain('Ler e-mails (rotina).md')
  })
})
