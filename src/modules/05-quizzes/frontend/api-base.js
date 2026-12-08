// Module 5 lives at /05-quizzes inside C3L, but the React app was written to
// call "/api/...". This one script, loaded before the React bundle, adds the
// module prefix to every such request in one place, instead of editing each
// fetch() call. Requests that already have the prefix are left alone.
;(() => {
  const prefix = '/05-quizzes'
  const originalFetch = window.fetch.bind(window)

  window.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(prefix + input, init)
    }
    if (input instanceof URL && input.origin === location.origin && input.pathname.startsWith('/api/')) {
      return originalFetch(new URL(prefix + input.pathname + input.search, location.origin), init)
    }
    return originalFetch(input, init)
  }
})()
