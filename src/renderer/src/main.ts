import { mount } from 'svelte'

import './styles/tokens/base.css'
import './styles/tokens/theme-a.css'
import './styles/tokens/theme-d.css'
import './styles/tokens/theme-e.css'
import './styles/components.css'
import './styles/global.css'

import { iniciarTema } from './tema'
import App from './App.svelte'

iniciarTema()

const app = mount(App, {
  target: document.getElementById('app')!
})

export default app
