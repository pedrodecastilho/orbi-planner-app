// Datas no horário local do computador, nos dois formatos que o Orbi usa.

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

/** AAAAMMDD, na data local (usado nos ids das tarefas). */
export function dataCompacta(quando: Date): string {
  return `${quando.getFullYear()}${doisDigitos(quando.getMonth() + 1)}${doisDigitos(quando.getDate())}`
}

/** AAAA-MM-DD, na data local (usado nos campos das notas e nos nomes de backup). */
export function dataComTracos(quando: Date): string {
  return `${quando.getFullYear()}-${doisDigitos(quando.getMonth() + 1)}-${doisDigitos(quando.getDate())}`
}

/** AAAA-MM-DDTHH:MM, na hora local (o campo `concluida_em` das tarefas). */
export function dataEHora(quando: Date): string {
  return `${dataComTracos(quando)}T${doisDigitos(quando.getHours())}:${doisDigitos(quando.getMinutes())}`
}
