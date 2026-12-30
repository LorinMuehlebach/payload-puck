import type { ComponentConfig } from '@puckeditor/core'
import { NavMenu, type NavPuck } from './NavMenu'
import { NAV_DEFAULTS } from './settings'

/**
 * The menu as a Puck block, for rendering: no fields, so it imports nothing from the editor and runs
 * on the server. The editor adds the fields (`block.editor.tsx`).
 */

export type CreateNavMenuOptions = {
  label?: string
}

export const createNavMenu = ({ label = 'Navigation menu' }: CreateNavMenuOptions = {}): ComponentConfig => ({
  label,
  defaultProps: {
    // Pages are picked by id, which a default cannot know.
    items: [{ kind: 'link', label: 'Home', href: '/' }],
    gap: '28px',
    ariaLabel: 'Main navigation',
    ...NAV_DEFAULTS,
  },
  // The block draws its own outermost element and hands it to Puck, see `dragRef`.
  inline: true,
  render: ({ puck, ...props }) => (
    <NavMenu
      props={props}
      puck={(puck as NavPuck | undefined)?.isEditing ? (puck as NavPuck) : undefined}
    />
  ),
})
