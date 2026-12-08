import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "node:fs";
import * as path from "node:path";
import type { AssessmentType } from "./Quiz";

export interface QuizRecord {
    id: number;
    title: string;
    description: string;

    // Optional for compatibility with older saved quizzes.
    assessmentType?: AssessmentType;

    // Sprint 3: Associate assessments with courses.
    // Older assessments are allowed to have no course.
    courseId?: string | null;

    // Sprint 3: Percentage of the course grade.
    // Older assessments may not have a saved weight.
    weight?: number;
}

export class QuizStorage {
    constructor(
        private readonly filePath: string = path.join(
            MODULE_DATA_DIR,
            "quizzes.json"
        )
    ) {}

    saveQuizzes(quizzes: QuizRecord[]): void {
        const directory = path.dirname(this.filePath);

        fs.mkdirSync(directory, { recursive: true });

        fs.writeFileSync(
            this.filePath,
            JSON.stringify(quizzes, null, 2),
            "utf-8"
        );
    }

    loadQuizzes(): QuizRecord[] {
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
            throw new Error("Quiz storage contains invalid JSON.");
        }

        if (
            !Array.isArray(data) ||
            !data.every(
                (item): item is QuizRecord =>
                    typeof item === "object" &&
                    item !== null &&
                    Number.isSafeInteger(item.id) &&
                    item.id > 0 &&
                    typeof item.title === "string" &&
                    item.title.trim() !== "" &&
                    typeof item.description === "string" &&
                    (
                        item.assessmentType === undefined ||
                        item.assessmentType === "Quiz" ||
                        item.assessmentType === "Midterm" ||
                        item.assessmentType === "Final Exam"
                    ) &&
                    (
                        item.courseId === undefined ||
                        item.courseId === null ||
                        (
                            typeof item.courseId === "string" &&
                            item.courseId.trim() !== ""
                        )
                    ) &&
                    (
                        item.weight === undefined ||
                        (
                            typeof item.weight === "number" &&
                            Number.isFinite(item.weight) &&
                            item.weight >= 0 &&
                            item.weight <= 100
                        )
                    )
            )
        ) {
            throw new Error(
                "Quiz storage contains invalid quiz data."
            );
        }

        const ids = data.map((quiz) => quiz.id);

        if (new Set(ids).size !== ids.length) {
            throw new Error(
                "Quiz storage contains duplicate quiz IDs."
            );
        }

        return data;
    }
}
