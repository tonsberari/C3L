import { AssessmentTimer } from "./AssessmentTimer";
import { QuizSettings } from "./QuizSettings";

import {
  AssessmentTimerStorage,
  AssessmentDeadlineRecord,
} from "./AssessmentTimerStorage";

export class AssessmentTimerManager {
  private records: AssessmentDeadlineRecord[];

  constructor(
    private storage = new AssessmentTimerStorage()
  ) {
    this.records = storage.load();
  }

  start(
    quizId: number,
    attemptId: number,
    studentId: string,
    settings: QuizSettings,
    now: Date = new Date()
  ) {
    if (
      !Number.isSafeInteger(quizId) ||
      quizId <= 0 ||
      !Number.isSafeInteger(attemptId) ||
      attemptId <= 0 ||
      !studentId.trim()
    ) {
      throw new Error("Invalid assessment attempt.");
    }

    studentId = studentId.trim();

    const existing = this.records.find(
      record => record.attemptId === attemptId
    );

    if (existing) {
      if (
        existing.quizId !== quizId ||
        existing.studentId !== studentId
      ) {
        throw new Error("Invalid attempt ownership.");
      }

      return AssessmentTimer.getStatus(
        existing.startedAt,
        existing.deadline,
        now
      );
    }

    const opening = settings.getStartDate();
    const closing = settings.getEndDate();

    if (opening && now < opening) {
      throw new Error("This assessment has not opened yet.");
    }

    if (closing && now >= closing) {
      throw new Error("This assessment is closed.");
    }

    const startedAt = now.toISOString();

    const deadline = AssessmentTimer.calculateDeadline(
      startedAt,
      settings
    ).toISOString();

    const record: AssessmentDeadlineRecord = {
      quizId,
      attemptId,
      studentId,
      startedAt,
      deadline,
    };

    const updated = [...this.records, record];

    this.storage.save(updated);
    this.records = updated;

    return AssessmentTimer.getStatus(
      startedAt,
      deadline,
      now
    );
  }

  getStatus(
    quizId: number,
    attemptId: number,
    studentId: string,
    now: Date = new Date()
  ) {
    const record = this.records.find(
      item =>
        item.quizId === quizId &&
        item.attemptId === attemptId &&
        item.studentId === studentId.trim()
    );

    if (!record) {
      throw new Error("Assessment attempt not found.");
    }

    return AssessmentTimer.getStatus(
      record.startedAt,
      record.deadline,
      now
    );
  }

  getExpiredAttempts(now: Date = new Date()) {
    return this.records
      .filter(record =>
        AssessmentTimer.getStatus(
          record.startedAt,
          record.deadline,
          now
        ).expired
      )
      .map(record => ({ ...record }));
  }
}
