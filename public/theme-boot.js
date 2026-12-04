;(() => {
  try {
    const id = document.querySelector('meta[name="tuckbar-id"]')?.content || 'tuckbar'
    const theme = localStorage.getItem(id + '.theme') || 'system'
    document.documentElement.dataset.theme =
      theme === 'system'
        ? matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : theme
  } catch {
    document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light'
  }
})()
