import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
const AdminCatalog = lazy(() => import('./components/AdminCatalog'))
const adminRoute = /^\/admin\/?$/.test(window.location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {adminRoute ? <Suspense fallback={<p>Cargando administración…</p>}><AdminCatalog /></Suspense> : <App />}
  </StrictMode>,
)
