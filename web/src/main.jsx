import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './lib/look.js' // before anything is drawn, so it never flashes the wrong colors
import '@fontsource-variable/archivo'
import './look.css'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)
