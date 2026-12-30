'use client'

import type { PuckIntegration } from '@delmaredigital/payload-puck/config'
import type { ReactNode } from 'react'
import type { CreateNavMenuOptions } from './block'
import { NavPagesFetcher } from './fetcher'
import { createNavMenuEditor } from './block.editor'

export type NavMenuEditorOptions = CreateNavMenuOptions & {
  /** Where Payload's REST API is. Default: `/api`. */
  api?: string
}

/**
 * The menu for payload-puck's editor. The canvas and the sidebar's page picker get every page,
 * drafts included, from the plugin's endpoints. Preview is prepared on the server by the menu's
 * part there (`./server`), which has the same name, exactly as the public page.
 */
export const navMenuPuckEditor = ({
  api = '/api',
  ...options
}: NavMenuEditorOptions = {}): PuckIntegration => ({
  name: 'nav-menu',
  components: { NavMenu: createNavMenuEditor(options) },
  categories: { navigation: { title: 'Navigation', components: ['NavMenu'] } },
  plugins: [
    {
      name: 'nav-menu-pages',
      overrides: {
        puck: ({ children }: { children: ReactNode }) => (
          <NavPagesFetcher api={api}>{children}</NavPagesFetcher>
        ),
      },
    },
  ],
  preview: {
    // Never runs: the server's part of the same name prepares Preview. `load` is only here
    // because the messages below need it.
    load: (data) => data,
    loading: 'Loading the menu’s pages …',
    failure: 'The menu could not load its pages.',
  },
})
