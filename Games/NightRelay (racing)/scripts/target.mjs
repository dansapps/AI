// What the browser scripts run against. Default is the packed game opened straight from disk; a web address works too.
//   TEST_BROWSER=/usr/bin/brave picks another Chromium browser.
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
export const target = a => /^https?:/.test(a ?? '') ? a.replace(/\/?$/, '/') : pathToFileURL(resolve(a || 'NightRelay.html')).href
export const browser = process.env.TEST_BROWSER ? { executablePath: process.env.TEST_BROWSER } : { channel: 'chrome' }
