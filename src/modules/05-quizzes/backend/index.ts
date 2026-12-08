import { Quiz } from "./Quiz";
import { MultipleChoiceQuestion } from "./MultipleChoiceQuestion";
import * as readline from "node:readline";

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const quizzes: Quiz[] = [];
let nextQuizID = 1;

function ask(question: string): Promise<string> {
    return new Promise((resolve) => {
        rl.question(question, resolve);
    });
}

async function main(): Promise<void> {
    let running = true;

    while (running) {
        console.log("\n=== LMS Quiz System ===");
        console.log("1. Create Quiz");
        console.log("2. View Quizzes");
        console.log("3. Try a Multiple-Choice Question");
        console.log("4. Exit");

        const choice = (await ask("Enter your choice: ")).trim();

        switch (choice) {
            case "1": {
                const title = await ask("Enter quiz title: ");

                if (title.trim() === "") {
                    console.log("Error: Quiz title cannot be empty.");
                    break;
                }

                const description = await ask(
                    "Enter quiz description: "
                );

                const quiz = new Quiz(
                    nextQuizID,
                    title,
                    description
                );

                quizzes.push(quiz);
                nextQuizID++;

                console.log("Quiz created successfully!");
                break;
            }

            case "2": {
                if (quizzes.length === 0) {
                    console.log("No quizzes available.");
                } else {
                    quizzes.forEach((quiz) => {
                        console.log();
                        quiz.displayQuiz();
                    });
                }
                break;
            }

            case "3": {
                try {
                    const question = new MultipleChoiceQuestion(
                        1,
                        "Which language is this project written in?",
                        ["Python", "TypeScript", "Java", "C#"],
                        1
                    );

                    console.log("\n" + question.text);
                    question.options.forEach((option, i) => {
                        console.log(`${i + 1}. ${option}`);
                    });

                    const input = (await ask("Choose an option number: ")).trim();
                    const selected = Number(input) - 1;

                    if (question.checkAnswer(selected)) {
                        console.log("Correct answer!");
                    } else {
                        console.log("Incorrect answer.");
                    }
                } catch (error) {
                    console.log(`Error: ${(error as Error).message}`);
                }
                break;
            }

            case "4":
                console.log("Exiting Quiz System...");
                running = false;
                break;

            default:
                console.log("Invalid choice. Try again.");
        }
    }

    rl.close();
}

main().catch((error) => {
    console.error("Unexpected error:", error);
    rl.close();
    process.exitCode = 1;
});