import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "node:fs";
import * as path from "node:path";

export interface MultipleChoiceQuestionRecord {
    id: number;
    text: string;
    options: string[];
    correctIndex: number;
    marks?: number;
}

export interface MultipleChoiceStorageData {
    questions: MultipleChoiceQuestionRecord[];
    quizQuestions: Record<string, number[]>;
}

export class MultipleChoiceQuestionStorage {
    constructor(
        private readonly filePath: string = path.join(
            MODULE_DATA_DIR,
            "multiple-choice-questions.json"
        )
    ) {}

    save(data: MultipleChoiceStorageData): void {
        const directory = path.dirname(this.filePath);

        fs.mkdirSync(directory, { recursive: true });

        fs.writeFileSync(
            this.filePath,
            JSON.stringify(data, null, 2),
            "utf-8"
        );
    }

    load(): MultipleChoiceStorageData {
        if (!fs.existsSync(this.filePath)) {
            return {
                questions: [],
                quizQuestions: {}
            };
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
                "Multiple-choice storage contains invalid JSON."
            );
        }

        if (
            typeof data !== "object" ||
            data === null ||
            Array.isArray(data)
        ) {
            throw new Error(
                "Multiple-choice storage contains invalid data."
            );
        }

        const stored = data as Record<string, unknown>;

        if (
            !Array.isArray(stored.questions) ||
            typeof stored.quizQuestions !== "object" ||
            stored.quizQuestions === null ||
            Array.isArray(stored.quizQuestions)
        ) {
            throw new Error(
                "Multiple-choice storage has an invalid format."
            );
        }

        const questions = stored.questions;

        if (
            !questions.every((item): item is MultipleChoiceQuestionRecord => {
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
                    typeof question.text === "string" &&
                    question.text.trim() !== "" &&
                    Array.isArray(question.options) &&
                    question.options.length >= 2 &&
                    question.options.every(
                        (option: unknown) =>
                            typeof option === "string" &&
                            option.trim() !== ""
                    ) &&
                    Number.isInteger(question.correctIndex) &&
                    (question.correctIndex as number) >= 0 &&
                    (question.correctIndex as number) <
    question.options.length &&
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
                "Multiple-choice storage contains invalid questions."
            );
        }

        const ids = questions.map((question) => question.id);

        if (new Set(ids).size !== ids.length) {
            throw new Error(
                "Multiple-choice storage contains duplicate IDs."
            );
        }

        const quizQuestions =
            stored.quizQuestions as Record<string, unknown>;

        const knownIds = new Set(ids);

        for (const [quizId, questionIds] of Object.entries(
            quizQuestions
        )) {
            if (
                !/^[1-9]\d*$/.test(quizId) ||
                !Number.isSafeInteger(Number(quizId)) ||
                !Array.isArray(questionIds) ||
                !questionIds.every(
                    (id: unknown) =>
                        Number.isSafeInteger(id) &&
                        knownIds.has(id as number)
                ) ||
                new Set(questionIds).size !== questionIds.length
            ) {
                throw new Error(
                    "Multiple-choice storage contains invalid quiz associations."
                );
            }
        }

        return {
            questions,
            quizQuestions: quizQuestions as Record<string, number[]>
        };
    }
}
