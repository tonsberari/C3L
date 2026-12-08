import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "fs";
import * as path from "path";
import {
  QuizSettings,
  type AssessmentMode
} from "./QuizSettings";

export interface QuizSettingsRecord {
  quizId: number;
  timeLimitMinutes: number;
  maxAttempts: number;
  passingScore: number;
  startDate: string | null;
  endDate: string | null;

  // Optional for compatibility with older saved records.
  assessmentMode?: AssessmentMode;
  allowBackwardNavigation?: boolean;
  questionsPerPage?: number;
  shuffleQuestions?: boolean;
}

export class QuizSettingsStorage {
  private filePath: string;

  constructor(
    filePath: string = path.join(
      MODULE_DATA_DIR,
      "quiz-settings.json"
    )
  ) {
    this.filePath = filePath;
  }

  save(records: QuizSettingsRecord[]): void {
    fs.mkdirSync(path.dirname(this.filePath), {
      recursive: true
    });

    const temporaryPath = `${this.filePath}.tmp`;

    fs.writeFileSync(
      temporaryPath,
      JSON.stringify(records, null, 2),
      "utf-8"
    );

    fs.renameSync(temporaryPath, this.filePath);
  }

  load(): QuizSettingsRecord[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    let data: unknown;

    try {
      data = JSON.parse(
        fs.readFileSync(this.filePath, "utf-8")
      );
    } catch {
      throw new Error("Unable to read quiz settings data.");
    }

    if (!Array.isArray(data)) {
      throw new Error("Invalid quiz settings data.");
    }

    const records: QuizSettingsRecord[] = [];
    const quizIds = new Set<number>();

    for (const rawRecord of data) {
      if (
        typeof rawRecord !== "object" ||
        rawRecord === null
      ) {
        throw new Error("Invalid quiz settings record.");
      }

      const record = rawRecord as Partial<QuizSettingsRecord>;

      if (
        !Number.isSafeInteger(record.quizId) ||
        (record.quizId ?? 0) <= 0 ||
        typeof record.timeLimitMinutes !== "number" ||
        typeof record.maxAttempts !== "number" ||
        typeof record.passingScore !== "number" ||
        (record.startDate !== null &&
          typeof record.startDate !== "string") ||
        (record.endDate !== null &&
          typeof record.endDate !== "string")
      ) {
        throw new Error("Invalid quiz settings record.");
      }

      const quizId = record.quizId as number;

      if (quizIds.has(quizId)) {
        throw new Error("Duplicate quiz settings record.");
      }

      const settings = new QuizSettings(quizId);

      settings.setTimeLimit(record.timeLimitMinutes);
      settings.setMaxAttempts(record.maxAttempts);
      settings.setPassingScore(record.passingScore);

      settings.setAvailabilityDates(
        record.startDate === null
          ? null
          : new Date(record.startDate as string),
        record.endDate === null
          ? null
          : new Date(record.endDate as string)
      );

      // Missing properties from older records use defaults.
      settings.setAssessmentMode(
        record.assessmentMode ?? "open"
      );

      settings.setAllowBackwardNavigation(
        record.allowBackwardNavigation ?? true
      );

      settings.setQuestionsPerPage(
        record.questionsPerPage ?? 5
      );

      settings.setShuffleQuestions(
        record.shuffleQuestions ?? false
      );

      quizIds.add(quizId);

      records.push({
        quizId: settings.getQuizID(),
        timeLimitMinutes: settings.getTimeLimit(),
        maxAttempts: settings.getMaxAttempts(),
        passingScore: settings.getPassingScore(),
        startDate:
          settings.getStartDate()?.toISOString() ?? null,
        endDate:
          settings.getEndDate()?.toISOString() ?? null,
        assessmentMode: settings.getAssessmentMode(),
        allowBackwardNavigation:
          settings.getAllowBackwardNavigation(),
        questionsPerPage: settings.getQuestionsPerPage(),
        shuffleQuestions: settings.getShuffleQuestions()
      });
    }

    return records;
  }
}
