'use client'

import { PuckConfigProvider } from '@delmaredigital/payload-puck/client'
import { editorConfig } from '@delmaredigital/payload-puck/config/editor'
import type { ReactNode } from 'react'
import { navMenuPuckEditor } from './nav-menu/editor'

// Once, at module scope.
const integrations = [navMenuPuckEditor()]
const stylesheets = ['/site.css']

export function EditorProvider({ children }: { children: ReactNode }) {
  return (
    <PuckConfigProvider
      config={editorConfig}
      integrations={integrations}
      editorStylesheets={stylesheets}
    >
      {children}
    </PuckConfigProvider>
  )
}
