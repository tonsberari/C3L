import * as path from 'node:path'

// All Module 5 data files live in src/modules/05-quizzes/data/ so they never
// mix with the repository root or another team's module. The folder is
// git-ignored (see ../.gitignore), so student/quiz data is never committed.
export const MODULE_DATA_DIR = path.join(import.meta.dir, '..', 'data')
