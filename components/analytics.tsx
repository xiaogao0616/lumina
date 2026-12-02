'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/**
 * GoatCounter page views: free, no cookies, no personal data. The site is a client-side app, so
 * the script's own on-load count is turned off and each route change is counted here instead.
 * Leave the code empty to turn counting off.
 */
export const GOATCOUNTER_CODE = 'xiaogao0616'
// Only the published site is counted, so local runs and Vercel previews don't inflate the numbers.
const COUNTED_HOST = 'xiaogao0616.github.io'

type GoatCounter = { no_onload?: boolean; count?: (vars: { path: string }) => void }
declare global { interface Window { goatcounter?: GoatCounter } }

// Each path is counted once per visit. Switching workspace tabs rewrites the address (see AutomataWorkspace),
// and that shouldn't send a page view, or a burst of them, every time.
const counted = new Set<string>()

export function Analytics() {
  const pathname = usePathname()
  useEffect(() => {
    // Automated browsers (test runs) aren't visitors: skip them, which also spares GoatCounter's rate limit.
    if (!GOATCOUNTER_CODE || window.location.hostname !== COUNTED_HOST || navigator.webdriver) return
    const path = window.location.pathname
    if (counted.has(path)) return
    counted.add(path)
    const count = () => window.goatcounter?.count?.({ path })
    if (document.getElementById('goatcounter-script')) { count(); return }
    window.goatcounter = { ...window.goatcounter, no_onload: true }
    const script = document.createElement('script')
    script.id = 'goatcounter-script'
    script.async = true
    script.src = 'https://gc.zgo.at/count.js'
    script.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`
    script.onload = count
    document.head.appendChild(script)
  }, [pathname])
  return null
}
