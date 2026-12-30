import type { ReactNode } from 'react'

export const metadata = { title: 'Navigation menu demo' }

export default function FrontendLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/site.css" />
      </head>
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  )
}
