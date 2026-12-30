import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import './styles.css'
import { App } from './App'
import { Safety } from './components/Safety'
import { keepUpdated } from './lib/update'

keepUpdated()

createRoot(document.getElementById('root')!).render(<StrictMode><Safety><App /></Safety></StrictMode>)
