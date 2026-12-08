import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "node:fs";
import * as path from "node:path";

import type {
  AssessmentSubmission,
  AssessmentAttemptRules,
  AssessmentQuestionReference,
  QuestionType,
} from "./AssessmentSubmission";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isQuestionType(value: unknown): value is QuestionType {
  return value === "multiple-choice" || value === "true-false" || value === "short-answer";
}

function isQuestionReference(value: unknown): value is AssessmentQuestionReference {
  return (
    isRecord(value) &&
    Number.isSafeInteger(value.questionId) &&
    (value.questionId as number) > 0 &&
    isQuestionType(value.type)
  );
}

function isAttemptRules(value: unknown): value is AssessmentAttemptRules {
  return (
    isRecord(value) &&
    (value.assessmentMode === "open" || value.assessmentMode === "strict") &&
    typeof value.allowBackwardNavigation === "boolean" &&
    Number.isInteger(value.questionsPerPage) &&
    (value.questionsPerPage as number) >= 1 &&
    (value.questionsPerPage as number) <= 5 &&
    typeof value.shuffleQuestions === "boolean"
  );
}

function isSubmission(value: unknown): value is AssessmentSubmission {
  if (!isRecord(value)) return false;

  const answers = value.answers;
  const order = value.questionOrder;

  return (
    Number.isSafeInteger(value.id) &&
    (value.id as number) > 0 &&
    Number.isSafeInteger(value.quizId) &&
    (value.quizId as number) > 0 &&
    typeof value.studentId === "string" &&
    value.studentId.trim().length > 0 &&
    Array.isArray(answers) &&
    answers.every(
      (answer: unknown) =>
        isRecord(answer) &&
        Number.isSafeInteger(answer.questionId) &&
        (answer.questionId as number) > 0 &&
        isQuestionType(answer.type) &&
        (answer.type === "multiple-choice"
          ? Number.isInteger(answer.answer) && (answer.answer as number) >= 0
          : answer.type === "short-answer"
            ? typeof answer.answer === "string"
            : typeof answer.answer === "boolean")
    ) &&
    (value.status === "in-progress" || value.status === "submitted") &&
    typeof value.startedAt === "string" &&
    typeof value.updatedAt === "string" &&
    (value.submittedAt === null || typeof value.submittedAt === "string") &&
    (order === undefined ||
      (Array.isArray(order) &&
        order.every(isQuestionReference) &&
        new Set(order.map(item => `${item.type}:${item.questionId}`)).size === order.length)) &&
    (value.currentPage === undefined ||
      (Number.isInteger(value.currentPage) && (value.currentPage as number) >= 0)) &&
    (value.attemptRules === undefined || isAttemptRules(value.attemptRules))
  );
}

export class AssessmentSubmissionStorage {
  constructor(
    private readonly filePath: string = path.join(
      MODULE_DATA_DIR,
      "assessment-submissions.json"
    )
  ) {}

  saveSubmissions(submissions: AssessmentSubmission[]): void {
    const directory = path.dirname(this.filePath);
    fs.mkdirSync(directory, { recursive: true });

    // Replace the saved file only after the complete JSON is written.
    const temporaryPath = `${this.filePath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(submissions, null, 2), "utf-8");
    fs.renameSync(temporaryPath, this.filePath);
  }

  loadSubmissions(): AssessmentSubmission[] {
    if (!fs.existsSync(this.filePath)) return [];

    let data: unknown;
    try {
      data = JSON.parse(fs.readFileSync(this.filePath, "utf-8"));
    } catch {
      throw new Error("Assessment storage contains invalid JSON.");
    }

    if (!Array.isArray(data) || !data.every(isSubmission)) {
      throw new Error("Assessment storage contains invalid data.");
    }

    // Existing records without questionOrder/currentPage/attemptRules
    // remain valid and are upgraded when an attempt is restored.
    return data;
  }
}
