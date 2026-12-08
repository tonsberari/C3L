// miniExpress: a tiny, dependency-free stand-in for the parts of Express
// that Group 9's original backend uses.
//
// Why this file exists:
//   Our quiz backend was written with Express (app.get, router.post,
//   res.status(...).json(...)). C3L runs on Bun + Elysia and does not allow
//   new dependencies, so we cannot install Express. Instead of rewriting
//   ~1,200 lines of tested route code, this file implements the same small
//   API (routing, :params, query, JSON bodies, middleware with next()) and
//   turns a standard Web `Request` into a standard Web `Response`.
//   The module's Elysia router (../index.ts) forwards every /api/* request here.
//
// Supported: app.get/post/put/patch/delete/use, Router(), express.json(),
//   app.locals, req.params/query/body/method/path/headers,
//   res.status/json/send/set/end.

// biome-ignore lint/suspicious/noExplicitAny: request bodies are untyped JSON, as in Express
type Body = any

export interface Request {
  method: string
  url: string
  path: string
  params: Record<string, string>
  query: Record<string, string | undefined>
  body: Body
  headers: Record<string, string>
}

export interface Response {
  statusCode: number
  status(code: number): Response
  json(body: unknown): Response
  send(body?: unknown): Response
  set(name: string, value: string): Response
  end(body?: unknown): Response
}

export type NextFunction = () => void
export type Handler = (req: Request, res: Response, next: NextFunction) => unknown

interface Layer {
  method: string | null // null = middleware (app.use)
  pattern: RegExp
  keys: string[]
  handler?: Handler
  router?: RouterImpl
}

/** Turns "/api/quizzes/:id" into a regular expression with named parameters. */
function compilePath(path: string, prefixOnly: boolean): { pattern: RegExp; keys: string[] } {
  const keys: string[] = []
  const source = path
    .replace(/\/$/, '')
    .split('/')
    .map((part) => {
      if (part.startsWith(':')) {
        keys.push(part.slice(1))
        return '([^/]+)'
      }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })
    .join('/')
  const end = prefixOnly ? '(?:/|$)' : '/?$'
  return { pattern: new RegExp(`^${source}${end}`), keys }
}

class ResponseBuilder implements Response {
  statusCode = 200
  headers = new Headers()
  body: string | null = null
  finished = false

  status(code: number): Response {
    this.statusCode = code
    return this
  }

  set(name: string, value: string): Response {
    this.headers.set(name, value)
    return this
  }

  json(body: unknown): Response {
    this.headers.set('content-type', 'application/json; charset=utf-8')
    this.body = JSON.stringify(body)
    this.finished = true
    return this
  }

  send(body?: unknown): Response {
    if (body !== undefined && body !== null && typeof body === 'object') {
      return this.json(body)
    }
    this.body = body === undefined || body === null ? null : String(body)
    this.finished = true
    return this
  }

  end(body?: unknown): Response {
    return this.send(body)
  }

  toWebResponse(): globalThis.Response {
    // 204 and 304 must not carry a body.
    const body = this.statusCode === 204 || this.statusCode === 304 ? null : this.body
    return new globalThis.Response(body, { status: this.statusCode, headers: this.headers })
  }
}

export class RouterImpl {
  protected layers: Layer[] = []

  private addRoute(method: string, path: string, handlers: Handler[]): this {
    const { pattern, keys } = compilePath(path, false)
    for (const handler of handlers) {
      this.layers.push({ method, pattern, keys, handler })
    }
    return this
  }

  get(path: string, ...handlers: Handler[]): this {
    return this.addRoute('GET', path, handlers)
  }
  post(path: string, ...handlers: Handler[]): this {
    return this.addRoute('POST', path, handlers)
  }
  put(path: string, ...handlers: Handler[]): this {
    return this.addRoute('PUT', path, handlers)
  }
  patch(path: string, ...handlers: Handler[]): this {
    return this.addRoute('PATCH', path, handlers)
  }
  delete(path: string, ...handlers: Handler[]): this {
    return this.addRoute('DELETE', path, handlers)
  }

  /** app.use(handler), app.use(router) or app.use("/prefix", handler). */
  use(pathOrHandler: string | Handler | RouterImpl, ...rest: (Handler | RouterImpl)[]): this {
    const path = typeof pathOrHandler === 'string' ? pathOrHandler : '/'
    const items = typeof pathOrHandler === 'string' ? rest : [pathOrHandler, ...rest]
    const { pattern, keys } = compilePath(path, true)
    for (const item of items) {
      if (item instanceof RouterImpl) {
        this.layers.push({ method: null, pattern, keys, router: item })
      } else {
        this.layers.push({ method: null, pattern, keys, handler: item })
      }
    }
    return this
  }

  /**
   * Runs the matching layers in order, like Express does.
   * Returns true when a handler sent a response.
   */
  async dispatch(req: Request, res: ResponseBuilder): Promise<boolean> {
    for (const layer of this.layers) {
      if (res.finished) return true
      if (layer.method !== null && layer.method !== req.method) continue

      const match = layer.pattern.exec(req.path)
      if (!match) continue

      const params: Record<string, string> = {}
      layer.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(match[index + 1] ?? '')
      })
      req.params = params

      if (layer.router) {
        if (await layer.router.dispatch(req, res)) return true
        continue
      }

      let calledNext = false
      await layer.handler?.(req, res, () => {
        calledNext = true
      })
      if (res.finished) return true
      if (!calledNext) return false
    }
    return res.finished
  }
}

export class Application extends RouterImpl {
  // biome-ignore lint/suspicious/noExplicitAny: Express-style shared state (timer manager, callbacks)
  locals: Record<string, any> = {}
  private bodyLimitBytes = 100 * 1024

  /**
   * Handles one Web request. `pathPrefix` (for example "/05-quizzes") is
   * removed first, because C3L passes the full URL to the module.
   */
  async handle(request: globalThis.Request, pathPrefix = ''): Promise<globalThis.Response> {
    const url = new URL(request.url)
    let path = url.pathname
    if (pathPrefix && path.startsWith(pathPrefix)) {
      path = path.slice(pathPrefix.length) || '/'
    }

    const res = new ResponseBuilder()
    const query: Record<string, string | undefined> = {}
    url.searchParams.forEach((value, key) => {
      query[key] = value
    })
    const headers: Record<string, string> = {}
    request.headers.forEach((value, key) => {
      headers[key] = value
    })

    let body: Body
    const contentType = request.headers.get('content-type') ?? ''
    if (request.method !== 'GET' && request.method !== 'HEAD' && contentType.includes('json')) {
      const text = await request.text()
      if (text.length > this.bodyLimitBytes) {
        return Response.json({ error: 'Request body is too large.' }, { status: 413 })
      }
      if (text.trim()) {
        try {
          body = JSON.parse(text)
        } catch {
          return Response.json({ error: 'Request body is not valid JSON.' }, { status: 400 })
        }
      }
    }

    const req: Request = {
      method: request.method,
      url: path + url.search,
      path,
      params: {},
      query,
      body,
      headers,
    }

    try {
      const handled = await this.dispatch(req, res)
      if (!handled) {
        return Response.json({ error: 'Not found.' }, { status: 404 })
      }
    } catch (error) {
      console.error('Module 5 API error:', error)
      return Response.json({ error: 'Internal server error.' }, { status: 500 })
    }

    return res.toWebResponse()
  }
}

/** Same call shape as Express `Router()` (called without `new`). */
export function Router(): RouterImpl {
  return new RouterImpl()
}

/** Same call shape as `express()`. */
function express(): Application {
  return new Application()
}

/** Same call shape as `express.json()`. Body parsing already happens in handle(). */
express.json = (_options?: { limit?: string }): Handler => {
  return (_req, _res, next) => next()
}

export default express
