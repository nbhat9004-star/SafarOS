import './globals.css'
import { Providers } from './providers'

export const metadata = {
  title: 'SafarOS — The Operating System for Travel Businesses',
  description: 'Manage travel bookings, customers, quotations, itineraries and agency operations in one intelligent workspace with SafarOS.',
  manifest: '/manifest.json',
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{__html:'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);'}} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}