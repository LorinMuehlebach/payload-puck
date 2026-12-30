import { baseConfig, extendConfig } from '@delmaredigital/payload-puck/config'
import { navMenuPuck } from './nav-menu/integration'

export const renderConfig = extendConfig({ base: baseConfig, integrations: [navMenuPuck()] })
