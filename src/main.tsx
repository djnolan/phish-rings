import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import SpikePage from './SpikePage.tsx'

// ?view=spike keeps the phase 1 page: tuning panel and poster crops.
const spike = new URLSearchParams(window.location.search).get('view') === 'spike'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {spike ? <SpikePage /> : <App />}
  </StrictMode>,
)
