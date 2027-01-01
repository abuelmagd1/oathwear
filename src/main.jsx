import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { ProductsProvider } from './context/ProductsContext'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { WishlistProvider } from './context/WishlistContext'
import { UIProvider } from './context/UIContext'
import { SiteContentProvider } from './context/SiteContentContext'
import { SiteSettingsProvider } from './context/SiteSettingsContext'
import { ReviewsProvider } from './context/ReviewsContext'
import './styles/index.css'

// Registered only in production — during `npm run dev` a service worker
// caching Vite's dev assets would fight with hot module reloading and
// serve stale code.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ProductsProvider>
          <AuthProvider>
            <UIProvider>
              <CartProvider>
                <WishlistProvider>
                  <SiteContentProvider>
                    <SiteSettingsProvider>
                      <ReviewsProvider>
                        <App />
                      </ReviewsProvider>
                    </SiteSettingsProvider>
                  </SiteContentProvider>
                </WishlistProvider>
              </CartProvider>
            </UIProvider>
          </AuthProvider>
        </ProductsProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </React.StrictMode>
)
