// Ponte (preload): a lista curta de funções que a tela pode pedir ao processo principal.
// A tela não acessa o disco nem o Windows diretamente; só chama o que está aqui.
// Nesta fatia a lista está vazia. Cada fatia nova acrescenta só o que precisa.

import { contextBridge } from 'electron'

const api = {}

contextBridge.exposeInMainWorld('api', api)
