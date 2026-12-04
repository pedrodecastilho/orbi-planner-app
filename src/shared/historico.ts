// O histórico de dias: o que a tela lê do Diário (Orbi/Diario/AAAA-MM-DD.md). Só leitura.

/** Uma linha da lista: os números do cabeçalho do diário. */
export interface DiaDoHistorico {
  /** AAAA-MM-DD */
  dia: string
  pomodoros: number
  focoMinutos: number
  pausaMinutos: number
  lancheMinutos: number
  almocoMinutos: number
  /** Só os dias encerrados têm a contagem; senão null. */
  concluidas: number | null
  adiadas: number | null
  /** 'automatico': o dia foi encerrado sozinho, na abertura seguinte (você esqueceu). */
  encerrado: 'manual' | 'automatico' | null
}

export interface ListaDoHistorico {
  dias: DiaDoHistorico[]
  /** Há dias mais antigos que os da lista. */
  temMais: boolean
}

export interface TarefaDoHistorico {
  titulo: string
  /** HH:MM; vazio se a hora não está no diário. */
  hora: string
}

/** Uma linha das tabelas de tempo do resumo (o tempo fica como o Diário o escreveu: "1 h 20 min"). */
export interface LinhaDeTempo {
  nome: string
  foco: string
  /** O mesmo tempo em minutos (lido do texto; 0 se não deu para ler). */
  minutos: number
  sessoes: number
}

/** O que o resumo escrito no diário diz sobre um dia. */
export interface DetalheDoDia {
  dia: string
  /** O diário tem o bloco do resumo (o dia foi encerrado). Sem ele, só há os números do cabeçalho. */
  temResumo: boolean
  concluidas: TarefaDoHistorico[]
  tempoPorTarefa: LinhaDeTempo[]
  tempoPorProjeto: LinhaDeTempo[]
}

export const DIAS_POR_PAGINA = 30
export const MAXIMO_DE_DIAS = 366

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** "2026-12-03" -> "quinta, 03/12". */
export function descreverDia(dia: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia)
  if (!m) return dia
  const data = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${DIAS[data.getDay()]}, ${m[3]}/${m[2]}`
}

export type ResultadoDaSemana =
  | {
      ok: true
      /** "2026-W49" */ semana: string
      /** "Orbi/Diario/Semanas/2026-W49.md" */ arquivo: string
    }
  | { ok: false; erro: string }
