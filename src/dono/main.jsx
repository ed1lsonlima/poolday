import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import '../index.css'
import './tema.css'
import DonoApp from './DonoApp.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename="/dono">
      <DonoApp />
      <Toaster position="top-center" />
    </BrowserRouter>
  </StrictMode>,
)
