import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "node:fs";
import * as path from "node:path";

export interface ShortAnswerQuestionRecord {
  id: number;
  quizId: number;
  text: string;
  maxMarks: number;
  expectedAnswer: string;
}

export class ShortAnswerQuestionStorage {
  constructor(
    private readonly filePath: string = path.join(
      MODULE_DATA_DIR,
      "short-answer-questions.json",
    ),
  ) {}

  // Save short-answer questions to a JSON file.
  save(questions: ShortAnswerQuestionRecord[]): void {
    const directory = path.dirname(this.filePath);

    fs.mkdirSync(directory, { recursive: true });

    fs.writeFileSync(
      this.filePath,
      JSON.stringify(questions, null, 2),
      "utf-8",
    );
  }

  // Load previously saved short-answer questions.
  load(): ShortAnswerQuestionRecord[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    const content = fs.readFileSync(this.filePath, "utf-8");

    let data: unknown;

    try {
      data = JSON.parse(content);
    } catch {
      throw new Error("Short-answer storage contains invalid JSON.");
    }

    if (
      !Array.isArray(data) ||
      !data.every((item): item is ShortAnswerQuestionRecord => {
        if (typeof item !== "object" || item === null || Array.isArray(item)) {
          return false;
        }

        const question = item as Record<string, unknown>;

        return (
          Number.isSafeInteger(question.id) &&
          (question.id as number) > 0 &&
          Number.isSafeInteger(question.quizId) &&
          (question.quizId as number) > 0 &&
          typeof question.text === "string" &&
          question.text.trim().length > 0 &&
          typeof question.maxMarks === "number" &&
          Number.isFinite(question.maxMarks) &&
          question.maxMarks > 0 &&
          typeof question.expectedAnswer === "string"
        );
      })
    ) {
      throw new Error("Short-answer storage contains invalid question data.");
    }

    const ids = data.map((question) => question.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error("Short-answer storage contains duplicate question IDs.");
    }

    return data;
  }
}
