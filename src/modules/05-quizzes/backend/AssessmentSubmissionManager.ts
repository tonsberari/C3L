import { randomInt } from "node:crypto";

import type {
  AssessmentSubmission,
  AssessmentResult,
  StudentAnswer,
  QuestionType,
  AssessmentAttemptRules,
  AssessmentQuestionReference,
} from "./AssessmentSubmission";

import { AssessmentSubmissionStorage } from "./AssessmentSubmissionStorage";

export interface AssessmentQuestion {
  id: number;
  type: QuestionType;
  text?: string;
  options?: string[];
  correctAnswer?: number | boolean;
  marks?: number;
}

function questionKey(question: { id: number; type: QuestionType }): string {
  return `${question.type}:${question.id}`;
}

function referenceKey(question: AssessmentQuestionReference): string {
  return `${question.type}:${question.questionId}`;
}

// Longest short answer a student may save.
export const MAX_SHORT_ANSWER_LENGTH = 5000;

const legacyRules: AssessmentAttemptRules = {
  assessmentMode: "open",
  allowBackwardNavigation: true,
  questionsPerPage: 5,
  shuffleQuestions: false,
};

export class AssessmentSubmissionManager {
  private submissions: AssessmentSubmission[] = [];
  private nextSubmissionId = 1;

  constructor(private readonly storage?: AssessmentSubmissionStorage) {
    if (this.storage) {
      this.submissions = this.storage.loadSubmissions();
      if (this.submissions.length > 0) {
        this.nextSubmissionId = Math.max(...this.submissions.map(item => item.id)) + 1;
      }
    }
  }

  private saveChanges(): void {
    this.storage?.saveSubmissions(this.submissions);
  }

  getSubmission(quizId: number, studentId: string): AssessmentSubmission | undefined {
    return this.submissions.find(
      submission => submission.quizId === quizId && submission.studentId === studentId.trim()
    );
  }

  // Existing callers may omit questions and rules. New API callers should
  // provide both to freeze the settings and question order at attempt start.
  startAssessment(
    quizId: number,
    studentId: string,
    questions?: AssessmentQuestion[],
    rules?: AssessmentAttemptRules
  ): AssessmentSubmission {
    if (!Number.isSafeInteger(quizId) || quizId <= 0 || !studentId.trim()) {
      throw new Error("Invalid assessment details.");
    }

    const existing = this.getSubmission(quizId, studentId);
    if (existing) {
      // Upgrade legacy attempts without reshuffling previously answered questions.
      if (questions && (!existing.questionOrder || !existing.attemptRules)) {
        const refs = questions.map(q => ({ questionId: q.id, type: q.type }));
        existing.questionOrder ??= refs;
        existing.attemptRules ??= { ...legacyRules };
        existing.currentPage ??= 0;
        this.saveChanges();
      }
      return existing;
    }

    if (rules && !questions) {
      throw new Error("Questions are required when configuring an attempt.");
    }

    const now = new Date().toISOString();
    const submission: AssessmentSubmission = {
      id: this.nextSubmissionId++,
      quizId,
      studentId: studentId.trim(),
      answers: [],
      status: "in-progress",
      startedAt: now,
      updatedAt: now,
      submittedAt: null,
    };

    if (questions) {
      const refs: AssessmentQuestionReference[] = questions.map(q => ({
        questionId: q.id,
        type: q.type,
      }));
      const keys = refs.map(referenceKey);
      if (new Set(keys).size !== keys.length) {
        throw new Error("Assessment has duplicate question identifiers.");
      }

      const attemptRules = rules ? { ...rules } : { ...legacyRules };
      if (attemptRules.shuffleQuestions) {
        for (let index = refs.length - 1; index > 0; index--) {
          const swapIndex = randomInt(index + 1);
          [refs[index], refs[swapIndex]] = [refs[swapIndex]!, refs[index]!];
        }
      }
      submission.questionOrder = refs;
      submission.currentPage = 0;
      submission.attemptRules = attemptRules;
    }

    this.submissions.push(submission);
    this.saveChanges();
    return submission;
  }

  // Uses persisted references, never randomizes an existing attempt again.
  getOrderedQuestions(
    quizId: number,
    studentId: string,
    questions: AssessmentQuestion[]
  ): AssessmentQuestion[] {
    const attempt = this.getSubmission(quizId, studentId);
    if (!attempt?.questionOrder) return questions;

    const lookup = new Map(questions.map(question => [questionKey(question), question]));
    const ordered = attempt.questionOrder.map(reference => {
      const question = lookup.get(referenceKey(reference));
      if (!question) throw new Error("An attempt question is no longer available.");
      return question;
    });
    // Do not silently inject newly added questions into an attempt already started.
    return ordered;
  }

  setCurrentPage(
    quizId: number,
    studentId: string,
    nextPage: number,
    questionCount: number
  ): AssessmentSubmission {
    const submission = this.getSubmission(quizId, studentId);
    if (!submission) throw new Error("Assessment has not been started.");
    if (submission.status === "submitted") {
      throw new Error("Submitted assessments cannot be changed.");
    }

    const rules = submission.attemptRules ?? legacyRules;
    const totalPages = Math.max(1, Math.ceil(questionCount / rules.questionsPerPage));
    if (!Number.isInteger(nextPage) || nextPage < 0 || nextPage >= totalPages) {
      throw new Error("Invalid assessment page.");
    }

    const currentPage = submission.currentPage ?? 0;
    if (!rules.allowBackwardNavigation && nextPage < currentPage) {
      throw new Error("Backward navigation is disabled for this assessment.");
    }

    submission.currentPage = nextPage;
    submission.updatedAt = new Date().toISOString();
    this.saveChanges();
    return submission;
  }

  private validateAnswer(answer: StudentAnswer, question: AssessmentQuestion): void {
    if (answer.questionId !== question.id || answer.type !== question.type) {
      throw new Error("Invalid question.");
    }
    if (question.type === "short-answer") {
      if (
        typeof answer.answer !== "string" ||
        !answer.answer.trim() ||
        answer.answer.length > MAX_SHORT_ANSWER_LENGTH
      ) {
        throw new Error("Invalid short answer.");
      }
    } else if (question.type === "multiple-choice") {
      if (
        typeof answer.answer !== "number" ||
        !Number.isInteger(answer.answer) ||
        answer.answer < 0 ||
        answer.answer >= (question.options?.length ?? 0)
      ) {
        throw new Error("Invalid multiple-choice answer.");
      }
    } else if (typeof answer.answer !== "boolean") {
      throw new Error("Invalid True/False answer.");
    }
  }

  saveAnswer(
    quizId: number,
    studentId: string,
    answer: StudentAnswer,
    questions: AssessmentQuestion[]
  ): AssessmentSubmission {
    const submission = this.getSubmission(quizId, studentId);
    if (!submission) throw new Error("Assessment has not been started.");
    if (submission.status === "submitted") {
      throw new Error("Submitted assessments cannot be changed.");
    }

    const question = questions.find(
      item => item.id === answer.questionId && item.type === answer.type
    );
    if (!question) throw new Error("Question not found.");

    // An emptied short-answer box removes the saved answer.
    const clearsShortAnswer = question.type === "short-answer" &&
      typeof answer.answer === "string" && !answer.answer.trim();
    if (!clearsShortAnswer) this.validateAnswer(answer, question);

    const rules = submission.attemptRules;
    if (rules && !rules.allowBackwardNavigation && submission.questionOrder) {
      const questionIndex = submission.questionOrder.findIndex(
        item => item.questionId === answer.questionId && item.type === answer.type
      );
      if (questionIndex < 0) throw new Error("Question is not part of this attempt.");
      const questionPage = Math.floor(questionIndex / rules.questionsPerPage);
      if (questionPage !== (submission.currentPage ?? 0)) {
        throw new Error("Answers can only be changed on the current page.");
      }
    }

    const existingIndex = submission.answers.findIndex(
      item => item.questionId === answer.questionId && item.type === answer.type
    );
    if (clearsShortAnswer) {
      if (existingIndex >= 0) submission.answers.splice(existingIndex, 1);
    } else if (existingIndex >= 0) {
      submission.answers[existingIndex] = { ...answer };
    } else {
      submission.answers.push({ ...answer });
    }
    submission.updatedAt = new Date().toISOString();
    this.saveChanges();
    return submission;
  }

  // manualMarks: instructor-awarded marks for short-answer questions, by question ID.
  private calculateResult(
    answers: StudentAnswer[],
    questions: AssessmentQuestion[],
    passingScore: number,
    manualMarks: ReadonlyMap<number, number> = new Map(),
    manualFeedback: ReadonlyMap<number, string> = new Map()
  ): AssessmentResult {
    let correctAnswers = 0;
    let incorrectAnswers = 0;
    let unansweredQuestions = 0;
    let totalMarksEarned = 0;
    let totalPossibleMarks = 0;
    let multipleChoiceMarks = 0;
    let multipleChoicePossibleMarks = 0;
    let trueFalseMarks = 0;
    let trueFalsePossibleMarks = 0;
    let shortAnswerMarks = 0;
    let shortAnswerPossibleMarks = 0;
    let pendingManualGrading = false;
    const questionResults = [];

    for (const question of questions) {
      const possibleMarks = question.marks ?? 1;
      if (!Number.isFinite(possibleMarks) || possibleMarks <= 0) {
        throw new Error("Invalid question marks.");
      }
      const studentAnswer = answers.find(
        item => item.questionId === question.id && item.type === question.type
      );

      // Short answers are marked by the instructor, not automatically.
      if (question.type === "short-answer") {
        const answered = studentAnswer !== undefined;
        const awarded = answered ? manualMarks.get(question.id) : 0;
        const pending = answered && awarded === undefined;
        const marksEarned = awarded ?? 0;

        if (!answered) unansweredQuestions++;
        else if (pending) pendingManualGrading = true;
        else if (marksEarned >= possibleMarks) correctAnswers++;
        else incorrectAnswers++;

        totalMarksEarned += marksEarned;
        totalPossibleMarks += possibleMarks;
        shortAnswerMarks += marksEarned;
        shortAnswerPossibleMarks += possibleMarks;

        questionResults.push({
          questionId: question.id,
          type: question.type,
          answered,
          correct: !pending && answered && marksEarned >= possibleMarks,
          marksEarned,
          possibleMarks,
          pendingManualGrading: pending,
          ...(!pending && manualFeedback.get(question.id)
            ? { feedback: manualFeedback.get(question.id) }
            : {}),
        });
        continue;
      }

      if (question.correctAnswer === undefined) {
        throw new Error("Question is missing a correct answer.");
      }

      const answered = studentAnswer !== undefined;
      const correct = answered && studentAnswer.answer === question.correctAnswer;
      const marksEarned = correct ? possibleMarks : 0;

      if (!answered) unansweredQuestions++;
      else if (correct) correctAnswers++;
      else incorrectAnswers++;

      totalMarksEarned += marksEarned;
      totalPossibleMarks += possibleMarks;

      if (question.type === "multiple-choice") {
        multipleChoiceMarks += marksEarned;
        multipleChoicePossibleMarks += possibleMarks;
      } else if (question.type === "true-false") {
        trueFalseMarks += marksEarned;
        trueFalsePossibleMarks += possibleMarks;
      }

      questionResults.push({
        questionId: question.id,
        type: question.type,
        answered,
        correct,
        marksEarned,
        possibleMarks,
        correctAnswer: question.correctAnswer,
      });
    }

    const percentage = totalPossibleMarks > 0
      ? Math.round((totalMarksEarned / totalPossibleMarks) * 10000) / 100
      : 0;

    return {
      totalQuestions: questions.length,
      correctAnswers,
      incorrectAnswers,
      unansweredQuestions,
      totalMarksEarned,
      totalPossibleMarks,
      multipleChoiceMarks,
      multipleChoicePossibleMarks,
      trueFalseMarks,
      trueFalsePossibleMarks,
      shortAnswerMarks,
      shortAnswerPossibleMarks,
      percentage,
      passingScore,
      passed: percentage >= passingScore,
      questionResults,
      gradingStatus: pendingManualGrading ? "pending" : "finalized",
    };
  }

  /**
   * Recalculates a submitted attempt that has short answers, using the
   * instructor's marks and feedback. Called whenever the attempt is read, so the
   * student sees the final score and feedback as soon as they are given (and
   * any later change the instructor makes to them).
   */
  applyManualGrades(
    quizId: number,
    studentId: string,
    questions: AssessmentQuestion[],
    passingScore: number,
    manualMarks: ReadonlyMap<number, number>,
    manualFeedback: ReadonlyMap<number, string> = new Map()
  ): AssessmentSubmission | undefined {
    const submission = this.getSubmission(quizId, studentId);
    const hasShortAnswers = submission?.result?.questionResults?.some(
      item => item.type === "short-answer"
    );
    if (submission?.status !== "submitted" || !hasShortAnswers) {
      return submission;
    }

    const result = this.calculateResult(
      submission.answers, questions, passingScore, manualMarks, manualFeedback
    );
    const changed = JSON.stringify(result) !== JSON.stringify(submission.result);
    if (changed) {
      submission.result = result;
      submission.updatedAt = new Date().toISOString();
      this.saveChanges();
    }
    return submission;
  }

  // Keep the old signature for other callers and existing tests.
  submitAssessment(
    quizId: number,
    studentId: string,
    questions: AssessmentQuestion[],
    passingScore?: number,
    allowIncomplete: boolean = false
  ): AssessmentSubmission {
    const submission = this.getSubmission(quizId, studentId);
    if (!submission) throw new Error("Assessment not found.");
    if (submission.status === "submitted") {
      throw new Error("Assessment has already been submitted.");
    }
    if (questions.length === 0) {
      throw new Error("Cannot submit an empty assessment.");
    }

    for (const question of questions) {
      const answer = submission.answers.find(
        item => item.questionId === question.id && item.type === question.type
      );
      if (answer) this.validateAnswer(answer, question);
      // Unanswered questions receive zero marks, as before.
    }

    if (passingScore !== undefined) {
      submission.result = this.calculateResult(submission.answers, questions, passingScore);
    }

    const now = new Date().toISOString();
    submission.status = "submitted";
    submission.submittedAt = now;
    submission.updatedAt = now;
    this.saveChanges();
    return submission;
  }

  getAllSubmissions(): AssessmentSubmission[] {
    return [...this.submissions];
  }
}
