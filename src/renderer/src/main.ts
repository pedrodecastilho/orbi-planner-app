import { mount } from 'svelte'

import './styles/tokens/base.css'
import './styles/tokens/theme-a.css'
import './styles/components.css'
import './styles/global.css'

import { seguirTemaDoWindows } from './tema'
import App from './App.svelte'

seguirTemaDoWindows()

const app = mount(App, {
  target: document.getElementById('app')!
})

export default app
