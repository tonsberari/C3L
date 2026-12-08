import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "node:fs";
import * as path from "node:path";

export interface TrueFalseQuestionRecord {
  id: number;
  quizId: number;
  text: string;
  correctAnswer: boolean;
  marks?: number;
}

export class TrueFalseQuestionStorage {
  constructor(
    private readonly filePath: string = path.join(
      MODULE_DATA_DIR,
      "true-false-questions.json"
    )
  ) {}

  save(questions: TrueFalseQuestionRecord[]): void {
    const directory = path.dirname(this.filePath);

    fs.mkdirSync(directory, { recursive: true });

    fs.writeFileSync(
      this.filePath,
      JSON.stringify(questions, null, 2),
      "utf-8"
    );
  }

  load(): TrueFalseQuestionRecord[] {
    if (!fs.existsSync(this.filePath)) {
      return [];
    }

    const content = fs.readFileSync(
      this.filePath,
      "utf-8"
    );

    let data: unknown;

    try {
      data = JSON.parse(content);
    } catch {
      throw new Error(
        "True/False storage contains invalid JSON."
      );
    }

    if (
      !Array.isArray(data) ||
      !data.every((item): item is TrueFalseQuestionRecord => {
        if (
          typeof item !== "object" ||
          item === null ||
          Array.isArray(item)
        ) {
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
          typeof question.correctAnswer === "boolean" &&
          (
            question.marks === undefined ||
            (
              typeof question.marks === "number" &&
              Number.isFinite(question.marks) &&
              question.marks > 0
            )
          )
        );
      })
    ) {
      throw new Error(
        "True/False storage contains invalid question data."
      );
    }

    const ids = data.map(question => question.id);

    if (new Set(ids).size !== ids.length) {
      throw new Error(
        "True/False storage contains duplicate question IDs."
      );
    }

    return data;
  }
}