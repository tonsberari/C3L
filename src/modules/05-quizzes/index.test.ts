// Integration tests for Module 5 inside C3L.
// They call the module's Elysia router directly, exactly as C3L mounts it,
// so they check the adapter (backend/miniExpress.ts) and the original routes together.
import { expect, test } from 'bun:test'
import mod from './index'

// Shape of the JSON fields these tests read from the API.
type ApiJson = {
  id: number
  status: string
  title: string
  responseId: number
  result: {
    gradingStatus: string
    totalMarksEarned: number
    questionResults: { type: string; feedback?: string }[]
  }
}
const json = async (res: Response) => (await res.json()) as ApiJson
const jsonList = async (res: Response) => (await res.json()) as ApiJson[]

const call = (method: string, path: string, body?: unknown) =>
  mod.router.handle(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  )

test('front page serves the React dashboard as HTML', async () => {
  const res = await call('GET', '/')
  expect(res.status).toBe(200)
  expect(res.headers.get('content-type')).toContain('text/html')
  expect(await res.text()).toContain('/05-quizzes/api-base.js')
})

test('health check answers through the API adapter', async () => {
  const res = await call('GET', '/api/health')
  expect(res.status).toBe(200)
  expect((await json(res)).status).toBe('ok')
})

test('quiz can be created, read, updated and deleted', async () => {
  const created = await call('POST', '/api/quizzes', {
    title: 'Integration test quiz',
    description: 'Created by index.test.ts',
  })
  expect(created.status).toBe(201)
  const { id } = await json(created)

  const read = await call('GET', `/api/quizzes/${id}`)
  expect(read.status).toBe(200)

  const updated = await call('PUT', `/api/quizzes/${id}`, {
    title: 'Updated title',
    description: 'Updated',
  })
  expect((await json(updated)).title).toBe('Updated title')

  const deleted = await call('DELETE', `/api/quizzes/${id}`)
  expect(deleted.status).toBe(204)
})

test('student can start and submit an assessment', async () => {
  const { id } = await json(
    await call('POST', '/api/quizzes', { title: 'Attempt test', description: '' }),
  )
  await call('POST', `/api/quizzes/${id}/questions/true-false`, {
    text: 'Bun runs TypeScript',
    correctAnswer: true,
  })

  const started = await call('POST', `/api/quizzes/${id}/assessment/start`, { studentId: 'test-student' })
  expect(started.status).toBe(200)

  const submitted = await call('POST', `/api/quizzes/${id}/assessment/submit`, {
    studentId: 'test-student',
  })
  expect(submitted.status).toBe(200)
  expect((await json(submitted)).status).toBe('submitted')

  await call('DELETE', `/api/quizzes/${id}`)
})

test('invalid input and unknown API routes are rejected', async () => {
  expect((await call('POST', '/api/quizzes', { title: '' })).status).toBe(400)
  expect((await call('GET', '/api/does-not-exist')).status).toBe(404)
})

test('short answers are part of the quiz and are graded by the instructor', async () => {
  const { id } = await json(
    await call('POST', '/api/quizzes', { title: 'Short answer test', description: '' }),
  )
  const question = await json(
    await call('POST', `/api/quizzes/${id}/questions/short-answer`, {
      text: 'Explain encapsulation.',
      maxMarks: 4,
      expectedAnswer: 'Hiding internal state',
    }),
  )
  const student = 'sa-test-student'
  await call('POST', `/api/quizzes/${id}/assessment/start`, { studentId: student })

  const quiz = await call('GET', `/api/quizzes/${id}/assessment?studentId=${student}`)
  const quizText = await quiz.text()
  expect(quizText).toContain('short-answer')
  expect(quizText).not.toContain('Hiding internal state') // expected answer stays private

  await call('PUT', `/api/quizzes/${id}/assessment/answer`, {
    studentId: student,
    questionId: question.id,
    type: 'short-answer',
    answer: 'It keeps data private inside an object.',
  })
  const submitted = await json(
    await call('POST', `/api/quizzes/${id}/assessment/submit`, { studentId: student }),
  )
  expect(submitted.result.gradingStatus).toBe('pending')

  const [response] = await jsonList(await call('GET', `/api/quizzes/${id}/short-answer/grading`))
  await call('PUT', `/api/quizzes/${id}/short-answer/grading/${response?.responseId}`, {
    marksAwarded: 3,
    feedback: 'Good',
  })

  const graded = await json(
    await call('GET', `/api/quizzes/${id}/assessment/status?studentId=${student}`),
  )
  expect(graded.result.gradingStatus).toBe('finalized')
  expect(graded.result.totalMarksEarned).toBe(3)
  expect(graded.result.questionResults.find((r) => r.type === 'short-answer')?.feedback).toBe('Good')

  await call('DELETE', `/api/quizzes/${id}`)
})
