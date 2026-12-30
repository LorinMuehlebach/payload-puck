'use client'

import type { PuckIntegration } from '@delmaredigital/payload-puck/config'
import type { ReactNode } from 'react'
import type { CreateNavMenuOptions } from './block'
import { editedIdFromLocation, editorLocale, NavPagesFetcher } from './fetcher'
import { createNavMenuEditor } from './block.editor'
import {
  NAV_LANGUAGES_ENDPOINT,
  NAV_PAGES_ENDPOINT,
  navReferences,
  withNavData,
  type NavLanguages,
  type NavPages,
} from './items'

export type NavMenuEditorOptions = CreateNavMenuOptions & {
  /** Where Payload's REST API is. Default: `/api`. */
  api?: string
}

/**
 * The menu for payload-puck's editor. The canvas and the sidebar's page picker get every page,
 * drafts included, from the plugin's endpoints. The Preview gets what a visitor would see, through
 * the same props the server fills on the public page.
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
    async load(data, { locale, signal }) {
      const refs = navReferences([data])
      if (!refs.pages.length && !refs.parents.length && !refs.languages) return data
      const lang = locale ?? editorLocale()
      const query = `?as=visitor${lang ? `&locale=${encodeURIComponent(lang)}` : ''}`
      const get = async <T,>(endpoint: string): Promise<T> => {
        const res = await fetch(`${api}${endpoint}${query}`, { credentials: 'include', signal })
        if (!res.ok) throw new Error('The menu could not load its pages.')
        return (await res.json()) as T
      }
      const [pages, languages] = await Promise.all([
        get<NavPages>(NAV_PAGES_ENDPOINT),
        refs.languages ? get<NavLanguages | null>(NAV_LANGUAGES_ENDPOINT) : null,
      ])
      // The page being edited: its address as a visitor sees it, if it is online.
      const id = editedIdFromLocation()
      const path = id ? pages[id]?.path : undefined
      return withNavData(data, { pages, ...(languages ? { languages } : {}), path })
    },
    loading: 'Loading the menu’s pages …',
    failure: 'The menu could not load its pages.',
  },
})
