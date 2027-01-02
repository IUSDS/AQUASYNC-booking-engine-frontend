import { useCallback, useEffect, useState } from 'react'
import { MemoryRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ToastProvider } from '../../../src/ui/Toast'
import { useToast } from '../../../src/hooks/useToast'
import { PreviewContext, usePreview } from './lib/context'
import { seed } from './lib/data'
import { Shell } from './shell'
import { ComparePanel } from './compare'
import { Tour } from './tour'
import { HowItCompares } from './pages/how-it-compares'
import { Today } from './pages/today'
import { Enquiries } from './pages/enquiries'
import { Listings } from './pages/listings'
import { Listing } from './pages/listing'
import { Buyers } from './pages/buyers'
import { Buyer } from './pages/buyer'
import { Sales } from './pages/sales'
import { Sale } from './pages/sale'
import { Sellers } from './pages/sellers'
import { Calendar } from './pages/calendar'
import { Contacts } from './pages/contacts'
import { Commission } from './pages/commission'
import { Documents } from './pages/documents'
import { Reports } from './pages/reports'
import { Firm } from './pages/firm'
import { PublicListing, SellerUpdate, Shortlist, SignIn, Valuation } from './outside/pages'

/** `#sales-s1` ↔ `/sales/s1`. Plain names, so a link to a screen survives being copied. */
const toPath = (/** @type {string} */ hash) => `/${hash.replace(/^#/, '').replaceAll('-', '/')}`
const toHash = (/** @type {string} */ path) => path.slice(1).replaceAll('/', '-')

function Provider({ children }) {
  const [db, setDb] = useState(seed)
  const [labels, setLabels] = useState(false)
  const [step, setStep] = useState(-1)
  const [compare, setCompare] = useState(true)
  // Which comparison is open, and on which page. Leaving the page closes it.
  const [open, setOpen] = useState({ id: '', on: '' })
  const toast = useToast()
  const navigate = useNavigate()

  const act = useCallback(
    (/** @type {(db: any) => any} */ change) => {
      const next = structuredClone(db)
      const said = change(next)
      setDb(next)
      if (typeof said === 'string') toast(said)
      else if (said) {
        toast(said.text)
        navigate(said.go)
      }
    },
    [db, toast, navigate],
  )
  const reset = () => {
    setDb(seed())
    setStep(-1)
    navigate('/')
    toast('Sample data is back to how it started')
  }
  return <PreviewContext value={{ db, act, reset, labels, setLabels, step, setStep, compare, setCompare, open, setOpen }}>{children}</PreviewContext>
}

/** Keeps the address bar and the page together, both ways. */
function HashSync() {
  const { pathname } = useLocation()
  const { setOpen } = usePreview()
  const navigate = useNavigate()
  useEffect(() => {
    setOpen((/** @type {{ on: string }} */ o) => (o.on === pathname ? o : { id: '', on: '' }))
    const want = toHash(pathname)
    if (window.location.hash.replace(/^#/, '') !== want) window.location.hash = want
    window.scrollTo(0, 0)
  }, [pathname, setOpen])
  useEffect(() => {
    const follow = () => navigate(toPath(window.location.hash))
    window.addEventListener('hashchange', follow)
    return () => window.removeEventListener('hashchange', follow)
  }, [navigate])
  return null
}

export function App() {
  return (
    <MemoryRouter initialEntries={[toPath(window.location.hash)]}>
      <ToastProvider>
        <Provider>
          <HashSync />
          <Routes>
            <Route path="/public/:id" element={<PublicListing />} />
            <Route path="/valuation" element={<Valuation />} />
            <Route path="/shortlist/:id" element={<Shortlist />} />
            <Route path="/update/:id" element={<SellerUpdate />} />
            <Route path="/signin" element={<SignIn />} />
            <Route element={<Shell />}>
              <Route path="/" element={<Today />} />
              <Route path="/enquiries/:id?" element={<Enquiries />} />
              <Route path="/listings" element={<Listings />} />
              <Route path="/listings/:id/:tab?" element={<Listing />} />
              <Route path="/buyers" element={<Buyers />} />
              <Route path="/buyers/:id" element={<Buyer />} />
              <Route path="/sales" element={<Sales />} />
              <Route path="/sales/:id/:tab?" element={<Sale />} />
              <Route path="/sellers" element={<Sellers />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/contacts/:id?" element={<Contacts />} />
              <Route path="/commission" element={<Commission />} />
              <Route path="/documents" element={<Documents />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/firm" element={<Firm />} />
              <Route path="/compare" element={<HowItCompares />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
          <ComparePanel />
          <Tour />
        </Provider>
      </ToastProvider>
    </MemoryRouter>
  )
}
