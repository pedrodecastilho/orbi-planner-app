// Trocar campos do frontmatter de uma nota SEM reescrever o resto.
//
// Regra de ouro: mexer só no necessário. A nota pode ter anotações, links e campos que o Orbi
// não conhece; tudo isso precisa sair daqui exatamente como entrou. Por isso NÃO reescrevemos o
// frontmatter inteiro: trocamos, acrescentamos ou tiramos só as linhas dos campos pedidos.
// O texto da nota (depois do segundo `---`) nunca é tocado.

// Começo, miolo e fim do bloco de frontmatter.
const BLOCO = /^(\uFEFF?---[ \t]*\r?\n)([\s\S]*?)(\r?\n---[ \t]*(?:\r?\n|$))/

/** Um campo a definir: o valor novo, ou null para tirar o campo da nota. */
export type CampoNovo = [chave: string, valor: string | null]

export interface CamposAlterados {
  texto: string
  /** O valor que cada campo tinha antes, como estava escrito (sem aspas); null se o campo não existia. */
  anteriores: Record<string, string | null>
}

function linhaDoCampo(chave: string): RegExp {
  // As chaves são fixas do Orbi (status, prioridade, prazo...); nunca vêm de fora.
  if (!/^[a-z_]+$/.test(chave)) throw new Error(`Chave de campo inválida: ${chave}`)
  return new RegExp(`^${chave}[ \\t]*:[ \\t]*(.*)$`)
}

function semAspas(valor: string): string {
  return valor.trim().replace(/^["']|["']$/g, '')
}

/**
 * Define (ou tira) campos no frontmatter de uma nota. Se `idNovo` for dado e a nota não tiver `id`,
 * acrescenta a linha `id:`. Não mexe em disco, por isso é fácil de testar.
 */
export function definirCamposNoTexto(
  texto: string,
  campos: CampoNovo[],
  idNovo: string | null = null
): CamposAlterados {
  const anteriores: Record<string, string | null> = {}
  for (const [chave] of campos) {
    linhaDoCampo(chave) // recusa nome de campo estranho já na entrada, em qualquer caso
    anteriores[chave] = null
  }

  const bloco = BLOCO.exec(texto)

  // Nota sem frontmatter: cria um (só se há algo a escrever); o texto original continua inteiro abaixo.
  if (!bloco) {
    const aEscrever = campos.filter(([, valor]) => valor !== null)
    if (aEscrever.length === 0 && !idNovo) return { texto, anteriores }
    const eol = texto.includes('\r\n') ? '\r\n' : '\n'
    const linhas = ['---']
    if (idNovo) linhas.push(`id: ${idNovo}`)
    for (const [chave, valor] of aEscrever) linhas.push(`${chave}: ${valor}`)
    linhas.push('---', '')
    return { texto: linhas.join(eol) + texto, anteriores }
  }

  const [inteiro, abre, miolo, fecha] = bloco
  const eol = abre.endsWith('\r\n') ? '\r\n' : '\n'
  const linhas = miolo === '' ? [] : miolo.split(/\r?\n/)

  for (const [chave, valor] of campos) {
    const padrao = linhaDoCampo(chave)
    const posicao = linhas.findIndex((linha) => padrao.test(linha))
    if (posicao >= 0) {
      anteriores[chave] = semAspas(padrao.exec(linhas[posicao])?.[1] ?? '')
      if (valor === null) linhas.splice(posicao, 1)
      else linhas[posicao] = `${chave}: ${valor}`
    } else if (valor !== null) {
      linhas.push(`${chave}: ${valor}`)
    }
  }

  if (idNovo && !linhas.some((linha) => /^id[ \t]*:[ \t]*\S/.test(linha))) {
    linhas.unshift(`id: ${idNovo}`)
  }

  return {
    texto: abre + linhas.join(eol) + fecha + texto.slice(inteiro.length),
    anteriores
  }
}
