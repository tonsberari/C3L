import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "fs";
import * as path from "path";

export interface ShortAnswerResponseRecord {
  responseId: number;
  attemptId: number;
  questionId: number;
  studentId: string;
  answerText: string;
  submittedAt: string;
  marksAwarded: number | null;
  feedback: string;
}

export class ShortAnswerResponseStorage {
  private filePath: string;

  constructor(
    filePath: string = path.join(
      MODULE_DATA_DIR,
      "short-answer-responses.json",
    ),
  ) {
    this.filePath = filePath;
  }

  save(responses: ShortAnswerResponseRecord[]): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

    fs.writeFileSync(this.filePath, JSON.stringify(responses, null, 2), "utf8");
  }

  load(): ShortAnswerResponseRecord[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    let records: unknown;

    try {
      records = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    } catch {
      throw new Error("Unable to read short-answer response data.");
    }

    if (!Array.isArray(records)) {
      throw new Error("Invalid short-answer response data.");
    }

    const responseIds = new Set<number>();
    const attemptQuestions = new Set<string>();
    const attemptOwners = new Map<number, string>();

    for (const record of records) {
      if (
        !record ||
        !Number.isSafeInteger(record.responseId) ||
        record.responseId <= 0 ||
        !Number.isSafeInteger(record.attemptId) ||
        record.attemptId <= 0 ||
        !Number.isSafeInteger(record.questionId) ||
        record.questionId <= 0 ||
        typeof record.studentId !== "string" ||
        !record.studentId.trim() ||
        typeof record.answerText !== "string" ||
        !record.answerText.trim() ||
        typeof record.submittedAt !== "string" ||
        Number.isNaN(Date.parse(record.submittedAt)) ||
        (record.marksAwarded !== null &&
          (typeof record.marksAwarded !== "number" ||
            !Number.isFinite(record.marksAwarded) ||
            record.marksAwarded < 0)) ||
        typeof record.feedback !== "string"
      ) {
        throw new Error("Invalid short-answer response record.");
      }

      if (responseIds.has(record.responseId)) {
        throw new Error("Duplicate response ID.");
      }

      responseIds.add(record.responseId);

      const key = `${record.attemptId}:${record.questionId}`;

      if (attemptQuestions.has(key)) {
        throw new Error("Duplicate response for attempt and question.");
      }

      attemptQuestions.add(key);

      const studentId = record.studentId.trim();
      const owner = attemptOwners.get(record.attemptId);

      if (owner !== undefined && owner !== studentId) {
        throw new Error("Attempt belongs to multiple students.");
      }

      attemptOwners.set(record.attemptId, studentId);
    }

    return records as ShortAnswerResponseRecord[];
  }
}
