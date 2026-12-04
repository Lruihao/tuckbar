export type Page = 'menu' | 'settings'
export type Section = 'appearance' | 'general' | 'configuration' | 'about'
export function routeFromHash(hash: string): { page: Page; section: Section } {
  const [page, section] = hash.replace(/^#\/?/, '').split('/')
  return {
    page: page === 'settings' ? 'settings' : 'menu',
    section:
      section === 'general' ||
      section === 'configuration' ||
      section === 'appearance' ||
      section === 'about'
        ? section
        : 'general',
  }
}
