import { MODULE_DATA_DIR } from "./dataPath";

import { AssessmentTimerManager } from "./AssessmentTimerManager";
import { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";
import * as fs from "fs";
import * as path from "path";

interface Draft {
  quizId: number;
  attemptId: number;
  studentId: string;
  questionId: number;
  answerText: string;
}

export class AssessmentAutoSubmission {
  private drafts: Draft[];

  constructor(
    private timers: AssessmentTimerManager,
    private questions: ShortAnswerQuestionManager,
    private responses: ShortAnswerResponseManager,
    private filePath: string | null = path.join(
      MODULE_DATA_DIR,
      "assessment-drafts.json"
    )
  ) {
    this.drafts =
      filePath !== null && fs.existsSync(filePath)
        ? JSON.parse(fs.readFileSync(filePath, "utf8"))
        : [];
  }

  private save(drafts: Draft[]) {
    if (this.filePath === null) {
      this.drafts = drafts;
      return;
    }

    fs.mkdirSync(path.dirname(this.filePath), {
      recursive: true
    });

    fs.writeFileSync(
      this.filePath + ".tmp",
      JSON.stringify(drafts, null, 2),
      "utf8"
    );

    fs.renameSync(
      this.filePath + ".tmp",
      this.filePath
    );

    this.drafts = drafts;
  }

  saveDraft(draft: Draft, now = new Date()) {
    const timer = this.timers.getStatus(
      draft.quizId,
      draft.attemptId,
      draft.studentId,
      now
    );

    if (timer.expired) {
      throw new Error("Assessment time has expired.");
    }

    const question = this.questions.getById(
      draft.questionId
    );

    if (
      !question ||
      question.getQuizId() !== draft.quizId
    ) {
      throw new Error("Question not found.");
    }

    if (typeof draft.answerText !== "string") {
      throw new Error("Invalid answer.");
    }

    const alreadySubmitted = this.responses
      .getResponsesForAttempt(draft.attemptId)
      .some(response =>
        response.getQuestionId() === draft.questionId
      );

    if (alreadySubmitted) {
      throw new Error("Answer already submitted.");
    }

    const updated = this.drafts.filter(item =>
      !(
        item.attemptId === draft.attemptId &&
        item.questionId === draft.questionId
      )
    );

    updated.push({
      ...draft,
      studentId: draft.studentId.trim()
    });

    this.save(updated);
  }

  getDrafts(
    quizId: number,
    attemptId: number,
    studentId: string
  ) {
    this.timers.getStatus(
      quizId,
      attemptId,
      studentId
    );

    return this.drafts.filter(item =>
      item.quizId === quizId &&
      item.attemptId === attemptId &&
      item.studentId === studentId.trim()
    );
  }

  submitExpired(now = new Date()): number {
    let submitted = 0;

    // No drafts means there is nothing to submit or save.
    if (this.drafts.length === 0) {
      return 0;
    }

    for (const attempt of
      this.timers.getExpiredAttempts(now)) {

      const drafts = this.drafts.filter(item =>
        item.quizId === attempt.quizId &&
        item.attemptId === attempt.attemptId &&
        item.studentId === attempt.studentId
      );

      // Skip expired attempts that have no remaining drafts.
      // This prevents unnecessary file writes.
      if (drafts.length === 0) {
        continue;
      }

      for (const draft of drafts) {
        const question = this.questions.getById(
          draft.questionId
        );

        if (
          !question ||
          question.getQuizId() !== draft.quizId
        ) {
          continue;
        }

        const exists = this.responses
          .getResponsesForAttempt(draft.attemptId)
          .some(response =>
            response.getQuestionId() === draft.questionId
          );

        if (!exists && draft.answerText.trim()) {
          this.responses.submitResponse(
            draft.attemptId,
            draft.questionId,
            draft.studentId,
            draft.answerText
          );

          submitted++;
        }
      }

      // Remove only drafts belonging to the processed attempt.
      const remainingDrafts = this.drafts.filter(item =>
        !(
          item.quizId === attempt.quizId &&
          item.attemptId === attempt.attemptId &&
          item.studentId === attempt.studentId
        )
      );

      this.save(remainingDrafts);
    }

    return submitted;
  }
}
