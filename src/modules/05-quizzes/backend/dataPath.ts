import * as os from 'node:os'
import * as path from 'node:path'

// All Module 5 data files live in src/modules/05-quizzes/data/ so they never
// mix with the repository root or another team's module. The folder is
// git-ignored (see ../.gitignore), so student/quiz data is never committed.
//
// During `bun test` a throw-away folder is used instead, so tests never add
// quizzes or questions to the data you use in the browser.
export const MODULE_DATA_DIR =
  process.env.NODE_ENV === 'test'
    ? path.join(os.tmpdir(), `c3l-05-quizzes-test-${process.pid}`)
    : path.join(import.meta.dir, '..', 'data')
