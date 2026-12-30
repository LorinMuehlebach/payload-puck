'use client'

import { useAuth } from '@payloadcms/ui'
import { useEffect, useState, type ReactNode } from 'react'
import { NavEditedPathContext, NavLanguagesContext, NavPagesContext } from './context'
import {
  NAV_LANGUAGES_ENDPOINT,
  NAV_PAGES_ENDPOINT,
  type NavLanguages,
  type NavPages,
} from './items'

/**
 * The id of the page open in payload-puck's editor, read from its address
 * (`/admin/puck-editor/<collection>/<id>`): the editor does not tell its plugins yet.
 */
export const editedIdFromLocation = (): string | undefined =>
  /\/puck-editor\/[^/]+\/([^/?#]+)/.exec(window.location.pathname)?.[1]

/** The editor's content language, from payload-puck's `?locale=`. */
export const editorLocale = (): string | null =>
  new URLSearchParams(window.location.search).get('locale')

/**
 * The editor's pages. Waits for a user: the admin renders its providers around the login screen too,
 * and does not mount them again after signing in. Loads again when the window gets the focus back,
 * since a page may have been created or renamed in another tab.
 */
export const NavPagesFetcher = ({
  api = '/api',
  children,
}: {
  api?: string
  children: ReactNode
}) => {
  const { user } = useAuth()
  const userId = user?.id
  const [pages, setPages] = useState<NavPages>({})
  const [languages, setLanguages] = useState<NavLanguages>()
  const [editedId, setEditedId] = useState<string>()

  useEffect(() => {
    if (!userId) return
    let gone = false
    const locale = editorLocale()
    const query = locale ? `?locale=${encodeURIComponent(locale)}` : ''
    const get = async <T,>(endpoint: string, set: (value: T) => void) => {
      try {
        const res = await fetch(`${api}${endpoint}${query}`, { credentials: 'include' })
        if (res.ok && !gone) set(((await res.json()) ?? undefined) as T)
      } catch {
        // The menu then shows only its links; the editor goes on working.
      }
    }
    const load = () => {
      setEditedId(editedIdFromLocation())
      return Promise.all([
        get(NAV_PAGES_ENDPOINT, setPages),
        get(NAV_LANGUAGES_ENDPOINT, setLanguages),
      ])
    }

    void load()
    window.addEventListener('focus', load)
    return () => {
      gone = true
      window.removeEventListener('focus', load)
    }
  }, [api, userId])

  return (
    <NavPagesContext.Provider value={pages}>
      <NavLanguagesContext.Provider value={languages}>
        <NavEditedPathContext.Provider value={editedId ? pages[editedId]?.path : undefined}>
          {children}
        </NavEditedPathContext.Provider>
      </NavLanguagesContext.Provider>
    </NavPagesContext.Provider>
  )
}
