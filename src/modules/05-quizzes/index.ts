// MODULE 5: Quiz & Assessment System (Group 9)
//
// Scope from the project brief:
//   - Create quizzes
//   - Multiple-choice / True-False / Short-answer questions
//   - Quiz settings, attempts, automatic grading, accommodations
//
// How this module is put together:
//   frontend/   The compiled React app (built from Group 9's original repo with
//               Vite base "/05-quizzes/"). Served by the routes below.
//   backend/    Group 9's original, tested quiz logic (managers, storage, grading,
//               timers) and its HTTP routes (backend/app.ts).
//   backend/miniExpress.ts
//               A small adapter so the original Express-style routes run inside
//               this Elysia router without adding Express as a dependency.
//   data/       JSON files written at runtime (git-ignored, never committed).
import { Elysia } from 'elysia'
import { defineModule, moduleBase } from '../../core/defineModule'
import { createApp } from './backend/app'
import { AssessmentSubmissionManager } from './backend/AssessmentSubmissionManager'
import { AssessmentSubmissionStorage } from './backend/AssessmentSubmissionStorage'
import { CourseManagementClient } from './backend/CourseManagementClient'
import { MultipleChoiceQuestionManager } from './backend/MultipleChoiceQuestionManager'
import { MultipleChoiceQuestionStorage } from './backend/MultipleChoiceQuestionStorage'
import { QuizManager } from './backend/QuizManager'
import { QuizSettingsManager } from './backend/QuizSettingsManager'
import { QuizSettingsStorage } from './backend/QuizSettingsStorage'
import { QuizStorage } from './backend/QuizStorage'
import { ShortAnswerQuestionManager } from './backend/ShortAnswerQuestionManager'
import { ShortAnswerQuestionStorage } from './backend/ShortAnswerQuestionStorage'
import { ShortAnswerResponseManager } from './backend/ShortAnswerResponseManager'
import { ShortAnswerResponseStorage } from './backend/ShortAnswerResponseStorage'
import { TrueFalseQuestionManager } from './backend/TrueFalseQuestionManager'
import { TrueFalseQuestionStorage } from './backend/TrueFalseQuestionStorage'

const base = moduleBase(import.meta.dir) // "/05-quizzes"
const frontendDirectory = `${import.meta.dir}/frontend`

// Optional link to Module 2 (Course Management). Leave unset to skip it.
const courseManagementApiUrl = process.env.COURSE_MANAGEMENT_API_URL ?? ''
const courseManagementClient = courseManagementApiUrl.trim()
  ? new CourseManagementClient(courseManagementApiUrl)
  : undefined

// Same wiring as the original backend/server.ts. Every storage class now
// defaults to this module's own data/ folder (see backend/dataPath.ts).
const api = createApp(
  new QuizManager(new QuizStorage()),
  new MultipleChoiceQuestionManager(new MultipleChoiceQuestionStorage()),
  new TrueFalseQuestionManager(new TrueFalseQuestionStorage()),
  new ShortAnswerQuestionManager(new ShortAnswerQuestionStorage()),
  new ShortAnswerResponseManager(new ShortAnswerResponseStorage()),
  new QuizSettingsManager(new QuizSettingsStorage()),
  new AssessmentSubmissionManager(new AssessmentSubmissionStorage()),
  courseManagementClient,
)
api.locals.enforceAssessmentTimer = true

// Automatic submission of expired timed attempts (was in server.ts).
// Only one interval may run per process: if this file is loaded again
// (C3L's tests load every module several times), the old one is stopped first.
// It does not run during `bun test`, so tests stay fast and deterministic.
const EXPIRY_TIMER_KEY = Symbol.for('c3l.05-quizzes.expiryTimer')
const timers = globalThis as unknown as Record<symbol, ReturnType<typeof setInterval> | undefined>

function processExpiredAssessments(): void {
  try {
    api.locals.submitExpired()
  } catch (error) {
    console.error('Module 5 automatic submission failed:', error)
  }
}

if (process.env.NODE_ENV !== 'test') {
  clearInterval(timers[EXPIRY_TIMER_KEY])
  processExpiredAssessments()
  const interval = setInterval(processExpiredAssessments, 1000)
  interval.unref()
  timers[EXPIRY_TIMER_KEY] = interval
}

const indexHtml = () => Bun.file(`${frontendDirectory}/index.html`)

export default defineModule({
  name: 'Module 5: Quiz & Assessment System',
  description: 'Quizzes, questions, attempts, auto-grading',

  router: new Elysia()
    // Front page: the React dashboard.
    .get(
      '/',
      async () =>
        new Response(await indexHtml().text(), {
          headers: { 'content-type': 'text/html; charset=utf-8' },
        }),
    )

    // Every API call (/05-quizzes/api/...) goes to the original backend routes.
    .all('/api/*', ({ request }) => api.handle(request, base), { parse: 'none' })

    // Compiled JavaScript and CSS of the React app.
    .get('/assets/:filename', ({ params }) => {
      if (!/^[-a-zA-Z0-9_.]+$/.test(params.filename)) {
        return new Response('Invalid filename', { status: 400 })
      }
      return Bun.file(`${frontendDirectory}/assets/${params.filename}`)
    })

    // Makes the React app's "/api/..." requests go to "/05-quizzes/api/...".
    .get('/api-base.js', () => Bun.file(`${frontendDirectory}/api-base.js`))
    .get('/favicon.svg', () => Bun.file(`${frontendDirectory}/favicon.svg`))
    .get('/icons.svg', () => Bun.file(`${frontendDirectory}/icons.svg`)),
})
