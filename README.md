# Orbi

Aplicativo de gestão de projetos, tarefas, pomodoro timer e lembretes.
Mostra só a tarefa de agora, cronometra o foco e lembra das pausas. Windows 11.

Feito com Electron + TypeScript, interface em Svelte (electron-vite).

## Como rodar em desenvolvimento

Precisa do Node.js instalado. No terminal, na pasta do projeto:

```
npm install
npm run dev
```

A janela abre e recarrega sozinha quando você salva um arquivo.

Em desenvolvimento o Orbi usa uma **pasta de teste** (`C:\Dev\orbi-cofre-teste`) em vez do seu cofre
real do Obsidian. Para usar outra pasta, defina `ORBI_COFRE` antes de rodar:

```
$env:ORBI_COFRE = "D:\minha-pasta-de-teste"
npm run dev
```

## Comandos úteis

| Comando | O que faz |
| --- | --- |
| `npm run dev` | abre o app em modo de desenvolvimento |
| `npm run typecheck` | confere os tipos do TypeScript e do Svelte |
| `npm test` | roda os testes automáticos (Vitest) |
| `npm run lint` | procura erros de estilo e de código |
| `npm run build` | gera o app compilado na pasta `out` |

## Onde fica cada coisa

- `src/main/`: processo principal (arquivos, bandeja, timer, notificações)
- `src/preload/`: a ponte, lista curta do que a tela pode pedir ao principal
- `src/renderer/`: as telas (Svelte) e o design system (`styles/`)
- `src/shared/`: tipos usados pelos dois lados
- `tests/`: testes automáticos
