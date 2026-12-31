import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/baloo-2/wght.css'
import '@fontsource/mukta/400.css'
import '@fontsource/mukta/600.css'
import '../styles.css'
import './admin.css'
import { Safety } from '../components/Safety'
import { Admin } from './Admin'

createRoot(document.getElementById('root')!).render(<StrictMode><Safety><Admin /></Safety></StrictMode>)
