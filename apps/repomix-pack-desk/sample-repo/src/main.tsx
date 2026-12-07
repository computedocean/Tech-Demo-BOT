import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles.css'

const mount = document.querySelector('#pebble-root')
if (!mount) {
  throw new Error('Pebble Board could not find its mount node.')
}

createRoot(mount).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
