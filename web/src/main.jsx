import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { applyTheme, savedTheme } from './lib/themes.js'
import '@fontsource-variable/figtree'
import '@fontsource-variable/outfit'
import '@fontsource-variable/sora'
import '@fontsource-variable/stix-two-text'
import './themes.css'
import './styles.css'

applyTheme(savedTheme()) // before anything is drawn, so it never flashes the wrong colors
createRoot(document.getElementById('root')).render(<App />)
