import { expect, it } from 'vitest'
import { routeFromHash } from './navigation'
it('supports the menu/settings deep links and defaults unknown routes safely', () => {
  expect(routeFromHash('#/settings/about')).toEqual({ page: 'settings', section: 'about' })
  expect(routeFromHash('#/menu')).toEqual({ page: 'menu', section: 'appearance' })
  expect(routeFromHash('#/unknown/script')).toEqual({ page: 'menu', section: 'appearance' })
})
