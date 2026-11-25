import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from './router/routes'
import { ToastProvider } from './ui/Toast'

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </BrowserRouter>
  )
}
