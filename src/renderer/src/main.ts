import { mount } from 'svelte'

import './styles/tokens/base.css'
import './styles/tokens/theme-a.css'
import './styles/tokens/theme-d.css'
import './styles/tokens/theme-e.css'
import './styles/components.css'
import './styles/global.css'

import { iniciarTema } from './tema'
import App from './App.svelte'
import Kanban from './telas/Kanban.svelte'

iniciarTema()

// A janela do Kanban abre esta mesma página com `#kanban`.
const app = mount(location.hash === '#kanban' ? Kanban : App, {
  target: document.getElementById('app')!
})

export default app
