# Protótipo técnico (fatia 0)

App descartável para responder, no seu Windows, 5 perguntas antes de construir o Orbi.
Ele **só lê** arquivos; não grava nada no cofre. Será apagado depois do teste.

## Como rodar

No PowerShell, dentro desta pasta (`prototipo`):

```
npm install
npm start
```

## O que testar (anote o que aconteceu em cada um)

1. **Procurar cofres:** aparece o seu cofre do Obsidian, com o caminho certo?
2. **Abrir a primeira nota do cofre:** o Obsidian abre essa nota?
3. **Mostrar notificação:** a notificação aparece **sem** o som padrão do Windows e você ouve **só** o som do Orbi?
4. **Notificação com botões:** aparecem "Feito" e "Adiar 10 min"? Ao clicar em cada um, aparece algo no Registro da janela?
5. **Ler estado agora:** leia com o "Não incomodar" desligado, depois ligue (Central de notificações, canto inferior direito) e leia de novo. O número mudou? Alguma linha do registro mudou?

## Arquivos

- `main.js`: processo principal (lê o Obsidian, mostra notificações, consulta o Windows).
- `preload.js`: a ponte, lista de funções que a tela pode pedir.
- `index.html` + `renderer.js`: a tela com os 5 botões.

## Observação técnica

Com o Node 26, o download automático do Electron trava ao descompactar. Se `npm start`
disser "Electron failed to install correctly", me avise: eu descompacto manualmente.
