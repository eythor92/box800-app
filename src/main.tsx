import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/inter/latin-ext-400.css'
import '@fontsource/inter/latin-ext-700.css'
import '@fontsource/barlow-condensed/latin-ext-800.css'
import './index.css'
import './modern.css'
import App from './App'
import { installSheetDrag } from './sheetDrag'
import { installTheme } from './theme'
import { installPushClicks } from './push'
import { installPull } from './pull'
import { installUpdates } from './update'
import { installAvatarZoom } from './avatarZoom'

installTheme()
installSheetDrag()
installUpdates()
installPull()
installAvatarZoom()
installPushClicks()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
