import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Tarefa } from '../src/shared/tipos'
import { prepararCofre } from '../src/main/cofre/estrutura'
import { itensDaRotinaDoDia } from '../src/main/cofre/tarefas'
import {
  lerItensDaRotina,
  planejarRotina,
  prepararRotinaDoDia,
  rotinaPrecisaDeTrabalho,
  valeNoDia,
  type ItemDaRotina
} from '../src/main/cofre/rotina'
import { lerTarefas, montarFilaDeFoco, ordenarFila } from '../src/main/cofre/tarefas'
import { mudarStatusDaTarefa } from '../src/main/cofre/status'
import { editarTarefa } from '../src/main/cofre/edicao'

const texto = (...linhas: string[]): string => linhas.join('\n')
const textos = (itens: ItemDaRotina[]): string[] => itens.map((i) => i.texto)

describe('lerItensDaRotina: itens', () => {
  it('lê os itens de uma lista, com ou sem caixa de seleção', () => {
    const itens = lerItensDaRotina(
      texto(
        '# Rotina',
        '',
        '- [ ] Ler e-mails',
        '- [x] Revisar agenda',
        '- Responder Teams',
        '* Fechar relatório'
      )
    )
    expect(textos(itens)).toEqual([
      'Ler e-mails',
      'Revisar agenda',
      'Responder Teams',
      'Fechar relatório'
    ])
    expect(itens.every((i) => i.frequencia === 'diaria')).toBe(true)
  })

  it('ignora texto solto e comentários', () => {
    expect(
      textos(
        lerItensDaRotina(
          texto(
            '# Rotina',
            'Os itens daqui entram na frente da fila.',
            '<!-- Exemplos. Edite ou apague. -->',
            '<!-- - [ ] Item comentado -->',
            '- [ ] Item de verdade'
          )
        )
      )
    ).toEqual(['Item de verdade'])
  })

  it('ignora comentário de várias linhas', () => {
    expect(
      textos(lerItensDaRotina(texto('<!--', '- [ ] escondido', '-->', '- [ ] visível')))
    ).toEqual(['visível'])
  })

  it('aceita quebras de linha do Windows e itens recuados', () => {
    expect(textos(lerItensDaRotina(['- [ ] A', '  - [ ] B'].join('\r\n')))).toEqual(['A', 'B'])
  })

  it('tira itens repetidos e vazios', () => {
    expect(textos(lerItensDaRotina(texto('- [ ] A', '- [ ] a', '- [ ] ', '-', '- [ ] B')))).toEqual(
      ['A', 'B']
    )
  })

  it('arquivo sem itens dá lista vazia', () => {
    expect(lerItensDaRotina('')).toEqual([])
    expect(lerItensDaRotina('só texto')).toEqual([])
  })
})

describe('lerItensDaRotina: frequências', () => {
  it('um título comum como "# Rotina" não muda a frequência', () => {
    expect(lerItensDaRotina(texto('# Rotina', '- [ ] A'))[0].frequencia).toBe('diaria')
  })

  it('"Diária", "Semanal" e "Mensal" com acento, maiúsculas e símbolos', () => {
    const itens = lerItensDaRotina(
      texto('## Diária', '- A', '## SEMANAL · sexta', '- B', '### Mensal: dia 15', '- C')
    )
    expect(itens.map((i) => i.frequencia)).toEqual(['diaria', 'semanal', 'mensal'])
  })

  it('a semanal entende um ou vários dias, com acento e "-feira"', () => {
    const dias = (titulo: string): number[] =>
      lerItensDaRotina(texto(titulo, '- X'))[0].diasDaSemana
    expect(dias('## Semanal · sexta')).toEqual([5])
    expect(dias('## Semanal · Sexta-feira')).toEqual([5])
    expect(dias('## Semanal · segunda e quarta')).toEqual([1, 3])
    expect(dias('## Semanal: terça, quinta')).toEqual([2, 4])
    expect(dias('## Semanal · sábado e domingo')).toEqual([0, 6])
    expect(dias('## Semanal · dias úteis')).toEqual([1, 2, 3, 4, 5])
  })

  it('semanal sem dia vale na segunda', () => {
    expect(lerItensDaRotina(texto('## Semanal', '- X'))[0].diasDaSemana).toEqual([1])
  })

  it('a mensal entende "dia N", "último dia" e assume dia 1', () => {
    const dia = (titulo: string): number | 'ultimo' =>
      lerItensDaRotina(texto(titulo, '- X'))[0].diaDoMes
    expect(dia('## Mensal · dia 15')).toBe(15)
    expect(dia('## Mensal · último dia')).toBe('ultimo')
    expect(dia('## Mensal · ultimo dia do mês')).toBe('ultimo')
    expect(dia('## Mensal')).toBe(1)
  })

  it('a frequência vale para os itens abaixo do título, até o próximo', () => {
    const itens = lerItensDaRotina(
      texto('- Solto', '## Semanal · sexta', '- Sexta 1', '- Sexta 2', '## Diária', '- Diário')
    )
    expect(itens.map((i) => [i.texto, i.frequencia])).toEqual([
      ['Solto', 'diaria'],
      ['Sexta 1', 'semanal'],
      ['Sexta 2', 'semanal'],
      ['Diário', 'diaria']
    ])
  })
})

describe('valeNoDia', () => {
  const diaria: ItemDaRotina = { texto: 'D', frequencia: 'diaria', diasDaSemana: [], diaDoMes: 1 }
  const sexta: ItemDaRotina = { texto: 'S', frequencia: 'semanal', diasDaSemana: [5], diaDoMes: 1 }
  const mensal = (dia: number | 'ultimo'): ItemDaRotina => ({
    texto: 'M',
    frequencia: 'mensal',
    diasDaSemana: [],
    diaDoMes: dia
  })

  it('a diária vale sempre', () => {
    expect(valeNoDia(diaria, '2026-11-17')).toBe(true)
  })
  it('a semanal só no dia da semana (20/11/2026 é sexta)', () => {
    expect(valeNoDia(sexta, '2026-11-20')).toBe(true)
    expect(valeNoDia(sexta, '2026-11-19')).toBe(false)
    expect(valeNoDia(sexta, '2026-11-21')).toBe(false)
  })
  it('a mensal no dia do mês', () => {
    expect(valeNoDia(mensal(1), '2026-12-01')).toBe(true)
    expect(valeNoDia(mensal(1), '2026-12-02')).toBe(false)
    expect(valeNoDia(mensal(15), '2026-11-15')).toBe(true)
  })
  it('último dia do mês, inclusive fevereiro e ano bissexto', () => {
    expect(valeNoDia(mensal('ultimo'), '2026-11-30')).toBe(true)
    expect(valeNoDia(mensal('ultimo'), '2026-11-29')).toBe(false)
    expect(valeNoDia(mensal('ultimo'), '2027-02-28')).toBe(true)
    expect(valeNoDia(mensal('ultimo'), '2028-02-29')).toBe(true)
  })
  it('dia 31 num mês curto vale no último dia', () => {
    expect(valeNoDia(mensal(31), '2026-11-30')).toBe(true)
    expect(valeNoDia(mensal(31), '2026-11-29')).toBe(false)
    expect(valeNoDia(mensal(31), '2026-12-31')).toBe(true)
  })
})

function item(texto: string, parcial: Partial<ItemDaRotina> = {}): ItemDaRotina {
  return { texto, frequencia: 'diaria', diasDaSemana: [], diaDoMes: 1, ...parcial }
}

function tarefa(arquivo: string, rotina: Tarefa['rotina'], parcial: Partial<Tarefa> = {}): Tarefa {
  return {
    id: 't-1',
    titulo: arquivo.replace('Rotinas/', '').replace('.md', ''),
    arquivo,
    status: 'pendente',
    prioridade: null,
    prazo: null,
    projeto: null,
    pomodoros: 0,
    estimativa: null,
    adiadaAte: null,
    rotina,
    chamado: null,
    atividade: null,
    ...parcial
  }
}

describe('planejarRotina', () => {
  const hoje = '2026-11-20' // sexta

  it('cria uma nota em Rotinas para cada item do dia que ainda não tem', () => {
    expect(planejarRotina([item('A'), item('B')], [], hoje)).toEqual([
      { tipo: 'criar', item: 'A', ordem: 0, arquivo: 'A.md' },
      { tipo: 'criar', item: 'B', ordem: 1, arquivo: 'B.md' }
    ])
  })

  it('não repete o trabalho: nota de hoje com a ordem certa não gera ação', () => {
    const feitas = [tarefa('Rotinas/A.md', { item: 'A', data: hoje, ordem: 0 })]
    expect(planejarRotina([item('A')], feitas, hoje)).toEqual([])
  })

  it('reinicia a nota de um dia anterior', () => {
    const ontem = [
      tarefa('Rotinas/A.md', { item: 'A', data: '2026-11-19', ordem: 0 }, { status: 'concluida' })
    ]
    expect(planejarRotina([item('A')], ontem, hoje)).toEqual([
      { tipo: 'reiniciar', arquivo: 'Rotinas/A.md', ordem: 0 }
    ])
  })

  it('a semanal de sexta não faz nada numa quinta, e nada reinicia fora do dia', () => {
    const semanal = item('Relatório', { frequencia: 'semanal', diasDaSemana: [5] })
    expect(planejarRotina([semanal], [], '2026-11-19')).toEqual([])
    const antiga = [
      tarefa('Rotinas/Relatório.md', { item: 'Relatório', data: '2026-11-13', ordem: 0 })
    ]
    expect(planejarRotina([semanal], antiga, '2026-11-19')).toEqual([])
    expect(planejarRotina([semanal], antiga, '2026-11-20')).toEqual([
      { tipo: 'reiniciar', arquivo: 'Rotinas/Relatório.md', ordem: 0 }
    ])
  })

  it('só reordena quando a ordem do Rotina.md mudou no meio do dia', () => {
    const t = [tarefa('Rotinas/A.md', { item: 'A', data: hoje, ordem: 0 })]
    expect(planejarRotina([item('B'), item('A')], t, hoje)).toEqual([
      { tipo: 'criar', item: 'B', ordem: 0, arquivo: 'B.md' },
      { tipo: 'reordenar', arquivo: 'Rotinas/A.md', ordem: 1 }
    ])
  })

  it('o item que saiu do Rotina.md vira tarefa comum', () => {
    const t = [tarefa('Rotinas/Velho.md', { item: 'Velho', data: hoje, ordem: 0 })]
    expect(planejarRotina([], t, hoje)).toEqual([
      { tipo: 'converter', arquivo: 'Rotinas/Velho.md' }
    ])
  })

  it('reconhece o item mesmo com maiúsculas diferentes', () => {
    const t = [tarefa('Rotinas/Ler e-mails.md', { item: 'Ler E-mails', data: hoje, ordem: 0 })]
    expect(planejarRotina([item('ler e-mails')], t, hoje)).toEqual([])
  })

  it('nota da rotina que ainda está em Tarefas (versão antiga) é movida para Rotinas', () => {
    const antiga = [tarefa('Ler e-mails.md', { item: 'Ler e-mails', data: '2026-11-19', ordem: 0 })]
    expect(planejarRotina([item('Ler e-mails')], antiga, hoje)).toEqual([
      { tipo: 'mover', arquivo: 'Ler e-mails.md' }
    ])
  })

  it('o nome de uma tarefa comum em Tarefas não atrapalha o nome na pasta Rotinas', () => {
    const comum = [tarefa('Ler e-mails.md', null)]
    expect(planejarRotina([item('Ler e-mails')], comum, hoje)).toEqual([
      { tipo: 'criar', item: 'Ler e-mails', ordem: 0, arquivo: 'Ler e-mails.md' }
    ])
  })

  it('dois itens que dão o mesmo nome de arquivo ganham números', () => {
    const acoes = planejarRotina([item('Ligar?'), item('Ligar*')], [], hoje)
    expect(acoes.map((a) => a.tipo === 'criar' && a.arquivo)).toEqual(['Ligar.md', 'Ligar 2.md'])
  })

  it('item com caracteres proibidos no nome do arquivo', () => {
    expect(planejarRotina([item('Enviar: relatório?')], [], hoje)[0]).toMatchObject({
      arquivo: 'Enviar relatório.md'
    })
  })
})

describe('ordenarFila com a rotina', () => {
  it('a rotina vem na frente, na ordem do Rotina.md, antes das outras', () => {
    const fila = ordenarFila([
      tarefa('Urgente.md', null, { prioridade: 'alta' }),
      tarefa('Rotinas/R2.md', { item: 'R2', data: '2026-11-20', ordem: 1 }),
      tarefa('Fazendo.md', null, { status: 'fazendo' }),
      tarefa('Rotinas/R1.md', { item: 'R1', data: '2026-11-20', ordem: 0 })
    ])
    expect(fila.map((t) => t.arquivo)).toEqual([
      'Rotinas/R1.md',
      'Rotinas/R2.md',
      'Fazendo.md',
      'Urgente.md'
    ])
  })
})

describe('prepararRotinaDoDia (com arquivos de verdade)', () => {
  let cofre: string
  let pasta: string
  let rotinas: string
  const sexta = new Date(2026, 10, 20, 9, 0, 0)
  const sabado = new Date(2026, 10, 21, 9, 0, 0)
  const proximaSexta = new Date(2026, 10, 27, 9, 0, 0)

  beforeEach(() => {
    cofre = mkdtempSync(join(tmpdir(), 'orbi-rotina-'))
    prepararCofre(cofre)
    pasta = join(cofre, 'Orbi', 'Tarefas')
    rotinas = join(cofre, 'Orbi', 'Rotinas')
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('# Rotina', '- [ ] Ler e-mails', '- [ ] Revisar agenda', '- [ ] Responder Teams')
    )
  })
  afterEach(() => {
    rmSync(cofre, { recursive: true, force: true })
  })

  it('cria as notas em Orbi/Rotinas, com id e campos da rotina, e deixa Tarefas limpa', () => {
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ criadas: 3 })
    expect(readdirSync(rotinas).sort()).toEqual([
      'Ler e-mails.md',
      'Responder Teams.md',
      'Revisar agenda.md'
    ])
    expect(readdirSync(pasta)).toEqual([])
    expect(readFileSync(join(rotinas, 'Ler e-mails.md'), 'utf8')).toBe(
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
    prepararRotinaDoDia(cofre, sexta)
    const antes = readFileSync(join(rotinas, 'Revisar agenda.md'), 'utf8')
    expect(prepararRotinaDoDia(cofre, sexta)).toEqual({
      criadas: 0,
      reiniciadas: 0,
      movidas: 0,
      convertidas: 0
    })
    expect(readFileSync(join(rotinas, 'Revisar agenda.md'), 'utf8')).toBe(antes)
    expect(rotinaPrecisaDeTrabalho(cofre, '2026-11-20')).toBe(false)
  })

  it('a rotina fica na frente da fila e mostra "1 de 3"; o título é o nome simples', () => {
    prepararRotinaDoDia(cofre, sexta)
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Ler e-mails')
    expect(fila.atual?.arquivo).toBe('Rotinas/Ler e-mails.md')
    expect(fila.proxima?.titulo).toBe('Revisar agenda')
    expect(fila.rotina).toEqual({ posicao: 1, total: 3 })
  })

  it('concluir uma nota da rotina grava na pasta certa e o contador avança', () => {
    prepararRotinaDoDia(cofre, sexta)
    expect(mudarStatusDaTarefa(cofre, 'Rotinas/Ler e-mails.md', 'concluida', sexta).ok).toBe(true)
    expect(readFileSync(join(rotinas, 'Ler e-mails.md'), 'utf8')).toContain('status: concluida')
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Revisar agenda')
    expect(fila.rotina).toEqual({ posicao: 2, total: 3 })
  })

  it('editar uma nota da rotina renomeia dentro de Rotinas', () => {
    prepararRotinaDoDia(cofre, sexta)
    const r = editarTarefa(
      cofre,
      'Rotinas/Ler e-mails.md',
      { titulo: 'Ler e-mails cedo', prioridade: null, prazo: null },
      sexta
    )
    expect(r.ok && r.tarefa.arquivo).toBe('Rotinas/Ler e-mails cedo.md')
    expect(existsSync(join(rotinas, 'Ler e-mails cedo.md'))).toBe(true)
    // e o dia seguinte continua achando a nota pelo campo rotina, não pelo nome
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ criadas: 0 })
  })

  it('tarefa comum em foco não mostra contador da rotina', () => {
    prepararRotinaDoDia(cofre, sexta)
    for (const a of ['Ler e-mails.md', 'Revisar agenda.md', 'Responder Teams.md']) {
      mudarStatusDaTarefa(cofre, `Rotinas/${a}`, 'concluida', sexta)
    }
    writeFileSync(join(pasta, 'Comum.md'), texto('---', 'id: t-9', '---', ''))
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Comum')
    expect(fila.rotina).toBeNull()
  })

  it('no dia seguinte reaproveita a nota: volta a pendente e zera os pomodoros', () => {
    prepararRotinaDoDia(cofre, sexta)
    const caminho = join(rotinas, 'Ler e-mails.md')
    writeFileSync(
      caminho,
      readFileSync(caminho, 'utf8')
        .replace('status: pendente', 'status: concluida')
        .replace('pomodoros: 0', 'pomodoros: 3')
        .replace('rotina_ordem: 0', 'rotina_ordem: 0\nadiada_ate: 2026-11-22')
    )

    expect(rotinaPrecisaDeTrabalho(cofre, '2026-11-21')).toBe(true)
    expect(prepararRotinaDoDia(cofre, sabado)).toMatchObject({ criadas: 0, reiniciadas: 3 })

    const nota = readFileSync(caminho, 'utf8')
    expect(nota).toContain('status: pendente')
    expect(nota).toContain('pomodoros: 0')
    expect(nota).toContain('rotina_data: 2026-11-21')
    expect(nota).not.toContain('adiada_ate')
    expect(readdirSync(rotinas)).toHaveLength(3)
  })

  it('preserva as anotações da nota ao reiniciar', () => {
    prepararRotinaDoDia(cofre, sexta)
    const caminho = join(rotinas, 'Ler e-mails.md')
    writeFileSync(caminho, readFileSync(caminho, 'utf8') + 'Minhas anotações sobre este item.\n')
    prepararRotinaDoDia(cofre, sabado)
    expect(readFileSync(caminho, 'utf8')).toContain('Minhas anotações sobre este item.')
  })

  describe('frequências com arquivos de verdade', () => {
    beforeEach(() => {
      writeFileSync(
        join(cofre, 'Orbi', 'Rotina.md'),
        texto(
          '## Diária',
          '- [ ] Todo dia',
          '## Semanal · sexta',
          '- [ ] Relatório',
          '## Mensal · dia 27',
          '- [ ] Fechamento'
        )
      )
    })

    it('na sexta dia 20 vale a diária e a semanal; a mensal ainda não', () => {
      prepararRotinaDoDia(cofre, sexta)
      expect(readdirSync(rotinas).sort()).toEqual(['Relatório.md', 'Todo dia.md'])
      const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
      expect(fila.rotina?.total).toBe(2)
    })

    it('no sábado a semanal sai da fila e a diária continua', () => {
      prepararRotinaDoDia(cofre, sexta)
      prepararRotinaDoDia(cofre, sabado)
      const fila = montarFilaDeFoco(cofre, [], '2026-11-21')
      expect(fila.atual?.titulo).toBe('Todo dia')
      expect(fila.rotina).toEqual({ posicao: 1, total: 1 })
      expect(fila.total).toBe(1) // a nota de sexta não conta como tarefa de hoje
    })

    it('na sexta seguinte (dia 27) voltam a semanal e a mensal', () => {
      prepararRotinaDoDia(cofre, sexta)
      prepararRotinaDoDia(cofre, sabado)
      expect(prepararRotinaDoDia(cofre, proximaSexta)).toMatchObject({ criadas: 1, reiniciadas: 2 })
      const fila = montarFilaDeFoco(cofre, [], '2026-11-27')
      expect(fila.rotina?.total).toBe(3)
      expect(readdirSync(rotinas).sort()).toEqual(['Fechamento.md', 'Relatório.md', 'Todo dia.md'])
    })
  })

  it('item que sai do Rotina.md vira tarefa comum e volta para Orbi/Tarefas', () => {
    prepararRotinaDoDia(cofre, sexta)
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('- [ ] Ler e-mails', '- [ ] Revisar agenda')
    )
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ convertidas: 1 })
    expect(existsSync(join(rotinas, 'Responder Teams.md'))).toBe(false)
    const nota = readFileSync(join(pasta, 'Responder Teams.md'), 'utf8')
    expect(nota).not.toContain('rotina')
    expect(
      lerTarefas(cofre).tarefas.find((t) => t.arquivo === 'Responder Teams.md')?.rotina
    ).toBeNull()
  })

  it('item novo no Rotina.md ganha nota no mesmo dia, e a ordem do arquivo manda', () => {
    prepararRotinaDoDia(cofre, sexta)
    writeFileSync(
      join(cofre, 'Orbi', 'Rotina.md'),
      texto('- [ ] Primeiro', '- [ ] Ler e-mails', '- [ ] Revisar agenda', '- [ ] Responder Teams')
    )
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ criadas: 1 })
    const fila = montarFilaDeFoco(cofre, [], '2026-11-20')
    expect(fila.atual?.titulo).toBe('Primeiro')
    expect(fila.rotina?.total).toBe(4)
  })

  it('item com aspas e dois-pontos não quebra o YAML', () => {
    writeFileSync(join(cofre, 'Orbi', 'Rotina.md'), texto('- [ ] Dizer "bom dia": time A'))
    prepararRotinaDoDia(cofre, sexta)
    expect(lerTarefas(cofre).tarefas[0].rotina?.item).toBe('Dizer "bom dia": time A')
  })

  it('sem Rotina.md ou sem itens, não faz nada', () => {
    rmSync(join(cofre, 'Orbi', 'Rotina.md'))
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ criadas: 0 })
    expect(readdirSync(rotinas)).toEqual([])
  })

  it('não confunde uma tarefa comum de mesmo nome com a nota da rotina', () => {
    writeFileSync(join(pasta, 'Ler e-mails.md'), 'MINHA NOTA')
    prepararRotinaDoDia(cofre, sexta)
    expect(readFileSync(join(pasta, 'Ler e-mails.md'), 'utf8')).toBe('MINHA NOTA')
    expect(existsSync(join(rotinas, 'Ler e-mails.md'))).toBe(true)
  })

  describe('migração das notas da primeira versão (em Orbi/Tarefas)', () => {
    function notaAntiga(): string {
      return texto(
        '---',
        'id: t-20261119-001',
        'status: concluida',
        'pomodoros: 2',
        'rotina: "Ler e-mails"',
        'rotina_data: 2026-11-19',
        'rotina_ordem: 0',
        '---',
        'Minhas anotações.',
        ''
      )
    }

    it('move a nota para Rotinas e já reinicia para o dia, sem perder as anotações', () => {
      writeFileSync(join(pasta, 'Ler e-mails.md'), notaAntiga())
      const r = prepararRotinaDoDia(cofre, sexta)
      expect(r).toMatchObject({ movidas: 1, reiniciadas: 1, criadas: 2 })
      expect(existsSync(join(pasta, 'Ler e-mails.md'))).toBe(false)
      const nota = readFileSync(join(rotinas, 'Ler e-mails.md'), 'utf8')
      expect(nota).toContain('status: pendente')
      expect(nota).toContain('rotina_data: 2026-11-20')
      expect(nota).toContain('id: t-20261119-001')
      expect(nota).toContain('Minhas anotações.')
    })

    it('a migração também acontece num dia em que o item não vale', () => {
      writeFileSync(
        join(cofre, 'Orbi', 'Rotina.md'),
        texto('## Semanal · segunda', '- [ ] Ler e-mails')
      )
      writeFileSync(join(pasta, 'Ler e-mails.md'), notaAntiga())
      prepararRotinaDoDia(cofre, sexta)
      expect(existsSync(join(rotinas, 'Ler e-mails.md'))).toBe(true)
      expect(existsSync(join(pasta, 'Ler e-mails.md'))).toBe(false)
    })

    it('nome já ocupado em Rotinas: a nota movida ganha número, nada é sobrescrito', () => {
      mkdirSync(rotinas, { recursive: true })
      writeFileSync(join(rotinas, 'Ler e-mails.md'), 'OUTRA NOTA')
      writeFileSync(join(pasta, 'Ler e-mails.md'), notaAntiga())
      prepararRotinaDoDia(cofre, sexta)
      expect(readFileSync(join(rotinas, 'Ler e-mails.md'), 'utf8')).toBe('OUTRA NOTA')
      expect(existsSync(join(rotinas, 'Ler e-mails 2.md'))).toBe(true)
    })
  })

  it('a nota renomeada por fora continua sendo a mesma rotina (campo rotina, não o nome)', () => {
    prepararRotinaDoDia(cofre, sexta)
    renameSync(join(rotinas, 'Ler e-mails.md'), join(rotinas, 'Outro nome.md'))
    expect(prepararRotinaDoDia(cofre, sexta)).toMatchObject({ criadas: 0 })
    expect(readdirSync(rotinas)).toHaveLength(3)
  })
})

describe('itens da rotina do dia (lista do bloco da Rotina da manhã)', () => {
  const tarefa = (
    arquivo: string,
    titulo: string,
    status: Tarefa['status'],
    rotina: Tarefa['rotina']
  ): Tarefa =>
    ({
      id: arquivo,
      arquivo,
      titulo,
      status,
      prioridade: null,
      prazo: null,
      projeto: null,
      pomodoros: 0,
      estimativa: null,
      adiadaAte: null,
      rotina
    }) as Tarefa

  it('lista só os itens de hoje, na ordem do Rotina.md, com o que já foi feito', () => {
    const itens = itensDaRotinaDoDia(
      [
        tarefa('Rotinas/B.md', 'Responder mensagens', 'pendente', {
          item: 'B',
          data: '2026-11-30',
          ordem: 1
        }),
        tarefa('Rotinas/A.md', 'Ler e-mails', 'concluida', {
          item: 'A',
          data: '2026-11-30',
          ordem: 0
        }),
        tarefa('Rotinas/C.md', 'Fechar o mês', 'pendente', {
          item: 'C',
          data: '2026-11-27',
          ordem: 2
        }),
        tarefa('Tarefas/D.md', 'Tarefa comum', 'pendente', null)
      ],
      '2026-11-30'
    )
    expect(itens).toEqual([
      { arquivo: 'Rotinas/A.md', titulo: 'Ler e-mails', concluida: true },
      { arquivo: 'Rotinas/B.md', titulo: 'Responder mensagens', concluida: false }
    ])
  })

  it('sem rotina hoje, a lista é vazia', () => {
    expect(itensDaRotinaDoDia([], '2026-11-30')).toEqual([])
  })
})
