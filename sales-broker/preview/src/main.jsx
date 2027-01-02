import { createRoot } from 'react-dom/client'
import './styles.css'
import { App } from './app'

createRoot(/** @type {HTMLElement} */ (document.getElementById('root'))).render(<App />)
