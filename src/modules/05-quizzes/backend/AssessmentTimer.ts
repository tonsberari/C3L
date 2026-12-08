import { QuizSettings } from "./QuizSettings";

export interface AssessmentTimerStatus {
  startedAt: string;
  deadline: string;
  serverTime: string;
  remainingSeconds: number;
  expired: boolean;
}

export class AssessmentTimer {
  static calculateDeadline(startedAt: string, settings: QuizSettings): Date {
    const start = new Date(startedAt);

    if (!Number.isFinite(start.getTime())) {
      throw new Error("Invalid assessment start time.");
    }

    const duration = settings.getTimeLimit() * 60 * 1000;

    const timeLimitDeadline = start.getTime() + duration;

    const closingDate = settings.getEndDate();

    const deadline = closingDate
      ? Math.min(timeLimitDeadline, closingDate.getTime())
      : timeLimitDeadline;

    const result = new Date(deadline);

    if (!Number.isFinite(result.getTime())) {
      throw new Error("Invalid assessment deadline.");
    }

    return result;
  }

  static getStatus(
    startedAt: string,
    deadline: string,
    now: Date = new Date(),
  ): AssessmentTimerStatus {
    const start = new Date(startedAt);
    const end = new Date(deadline);

    if (!Number.isFinite(start.getTime())) {
      throw new Error("Invalid assessment start time.");
    }

    if (!Number.isFinite(end.getTime()) || end.getTime() < start.getTime()) {
      throw new Error("Invalid assessment deadline.");
    }

    if (!Number.isFinite(now.getTime())) {
      throw new Error("Invalid current date.");
    }

    const remainingMilliseconds = end.getTime() - now.getTime();

    const remainingSeconds = Math.max(
      0,
      Math.ceil(remainingMilliseconds / 1000),
    );

    return {
      startedAt: start.toISOString(),
      deadline: end.toISOString(),
      serverTime: now.toISOString(),
      remainingSeconds,
      expired: remainingMilliseconds <= 0,
    };
  }
}
