/**
 * The menu's server side: the Payload plugin, which brings the menu's part for
 * payload-puck's `resolvePuckData`. Plain server code, so Payload's
 * CLI can load the config. The block is in `./integration` (render config) and `./editor`.
 */
export { navMenuPlugin } from './plugin'
export { navMenuServer } from './server'
export type { NavPagesOptions, NavPageDoc } from './load'
