// Tipos e textos dos lembretes que aparecem na pausa do Pomodoro. Iguais nos dois lados.

export type CategoriaDoLembrete = 'agua' | 'pausa'

/** Um lembrete que venceu e aparece na pausa atual. */
export interface LembreteDaPausa {
  titulo: string
  /** Define a cor da etiqueta: água é azul (hidratação); o resto usa a cor de pausa. */
  categoria: CategoriaDoLembrete
}

/** Minúsculas e sem acento, para reconhecer "Água", "agua" e "ÁGUA" do mesmo jeito. */
export function semAcento(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function categoriaDoTitulo(titulo: string): CategoriaDoLembrete {
  return semAcento(titulo).includes('agua') ? 'agua' : 'pausa'
}

/** A frase da pausa, de acordo com os lembretes que venceram (voz do companheiro sereno). */
export function fraseDaPausaComLembretes(lembretes: LembreteDaPausa[]): string {
  const agua = lembretes.some((l) => l.categoria === 'agua')
  const alongar = lembretes.some((l) => semAcento(l.titulo).includes('along'))
  const outros = lembretes.filter(
    (l) => l.categoria !== 'agua' && !semAcento(l.titulo).includes('along')
  )

  if (agua && alongar) return 'Hora de uma pausa. Beba água e alongue.'
  if (agua) return 'Hora de uma pausa. Beba água.'
  if (alongar || lembretes.length === 0) return 'Hora de uma pausa. Levante e alongue.'
  return outros.length > 0 ? 'Hora de uma pausa. Veja os lembretes abaixo.' : ''
}

/** Um lembrete de horário fixo que está na tela esperando a resposta (Feito ou Adiar). */
export interface LembreteAtivo {
  /** Identifica a ocorrência de hoje; é o que a tela devolve ao responder. */
  id: string
  titulo: string
  categoria: CategoriaDoLembrete
  /** A hora marcada, "12:00". */
  hora: string
  /** Pode adiar? (Só uma vez: depois do adiamento, só Feito.) */
  podeAdiar: boolean
}

export type RespostaAoLembrete = 'feito' | 'adiar'

/** Os botões da notificação do Windows, na ordem: Feito primeiro; Adiar só se ainda pode. */
export function botoesDoLembrete(podeAdiar: boolean): Array<{
  resposta: RespostaAoLembrete
  texto: string
}> {
  const feito = { resposta: 'feito' as const, texto: 'Feito' }
  return podeAdiar ? [feito, { resposta: 'adiar' as const, texto: 'Adiar 10 min' }] : [feito]
}
