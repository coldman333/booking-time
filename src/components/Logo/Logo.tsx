import React from 'react'

// Inline styles, because the admin panel renders the logo without the site's Tailwind classes.
export const LogoMark = () => (
  // eslint-disable-next-line @next/next/no-img-element
  <img alt="BookTime" src="/favicon.svg" width={24} height={24} style={{ display: 'block' }} />
)

export const Logo = () => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 24, fontWeight: 700, lineHeight: 1 }}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img alt="" src="/favicon.svg" width={34} height={34} />
    BookTime
  </span>
)
