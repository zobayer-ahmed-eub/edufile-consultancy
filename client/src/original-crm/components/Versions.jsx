import React from 'react'

// Browser-safe replacement for the Electron-only version panel.
// This component is retained for compatibility even though the current web CRM does not render it.
export default function Versions() {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'Browser'
  return (
    <ul className="versions">
      <li className="electron-version">Web CRM</li>
      <li className="chrome-version">{ua}</li>
    </ul>
  )
}
