import { QuizSettings } from "./QuizSettings";

export type AvailabilityStatus = "available" | "not-open" | "closed";

export interface AvailabilityResult {
  status: AvailabilityStatus;
  available: boolean;
  message: string;
  startDate: string | null;
  endDate: string | null;
  timeLimitMinutes: number;
}

export class AssessmentAvailability {
  static check(
    settings: QuizSettings,
    now: Date = new Date(),
  ): AvailabilityResult {
    if (!Number.isFinite(now.getTime())) {
      throw new Error("Invalid current date.");
    }

    const start = settings.getStartDate();
    const end = settings.getEndDate();

    const details = {
      startDate: start?.toISOString() ?? null,
      endDate: end?.toISOString() ?? null,
      timeLimitMinutes: settings.getTimeLimit(),
    };

    if (start !== null && now.getTime() < start.getTime()) {
      return {
        ...details,
        status: "not-open",
        available: false,
        message: "This assessment has not opened yet.",
      };
    }

    if (end !== null && now.getTime() >= end.getTime()) {
      return {
        ...details,
        status: "closed",
        available: false,
        message: "This assessment is closed.",
      };
    }

    return {
      ...details,
      status: "available",
      available: true,
      message: "This assessment is available.",
    };
  }
}
