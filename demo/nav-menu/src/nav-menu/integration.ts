import type { PuckIntegration } from '@delmaredigital/payload-puck/config'
import { createNavMenu, type CreateNavMenuOptions } from './block'

/**
 * The menu for payload-puck's render config: the block and its category. Server-safe; the editor
 * uses `navMenuPuckEditor` from `./editor`, which adds the page data for the canvas and Preview.
 */
export const navMenuPuck = (options: CreateNavMenuOptions = {}): PuckIntegration => ({
  name: 'nav-menu',
  components: { NavMenu: createNavMenu(options) },
  categories: { navigation: { title: 'Navigation', components: ['NavMenu'] } },
})
