import { TrueFalseQuestion } from "./TrueFalseQuestion";
import { TrueFalseQuestionStorage } from "./TrueFalseQuestionStorage";

export class TrueFalseQuestionManager {
  private questions = new Map<number, TrueFalseQuestion>();
  private nextId = 1;

  constructor(
    private readonly storage?: TrueFalseQuestionStorage
  ) {
    // Load saved questions when storage is provided.
    if (this.storage) {
      const savedQuestions = this.storage.load();

      for (const record of savedQuestions) {
        const question = new TrueFalseQuestion(
          record.id,
          record.quizId,
          record.text,
          record.correctAnswer,
          record.marks ?? 1
        );

        this.questions.set(question.getQuestionId(), question);
      }

      // Continue numbering after the highest saved ID.
      if (this.questions.size > 0) {
        this.nextId =
          Math.max(...this.questions.keys()) + 1;
      }
    }
  }

  // Save True/False questions to JSON.
  private saveChanges(): void {
    if (!this.storage) {
      return;
    }

    const records = [...this.questions.values()].map(
      (question) => ({
        id: question.getQuestionId(),
        quizId: question.getQuizId(),
        text: question.getQuestionText(),
        correctAnswer: question.getCorrectAnswer(),
        marks: question.getMarks()
      })
    );

    this.storage.save(records);
  }

  // Create a new True/False question with assigned marks.
  create(
    quizId: number,
    text: string,
    correctAnswer: boolean,
    marks: number = 1
  ): TrueFalseQuestion {
    const question = new TrueFalseQuestion(
      this.nextId,
      quizId,
      text,
      correctAnswer,
      marks
    );

    this.questions.set(question.getQuestionId(), question);
    this.nextId++;

    this.saveChanges();

    return question;
  }

  // Retrieve a question by ID.
  getById(id: number): TrueFalseQuestion | undefined {
    return this.questions.get(id);
  }

  // Get all True/False questions belonging to a quiz.
  getQuestionsForQuiz(quizId: number): TrueFalseQuestion[] {
    return [...this.questions.values()].filter(
      (question) => question.getQuizId() === quizId
    );
  }

  // Edit an existing True/False question.
  update(
    id: number,
    text: string,
    correctAnswer: boolean,
    marks?: number
  ): TrueFalseQuestion {
    const question = this.questions.get(id);

    if (!question) {
      throw new Error("True/False question not found.");
    }

    if (typeof correctAnswer !== "boolean") {
      throw new Error("Correct answer must be true or false.");
    }

    if (typeof text !== "string" || !text.trim()) {
      throw new Error("Question text cannot be empty.");
    }

    if (
      marks !== undefined &&
      (!Number.isFinite(marks) || marks <= 0)
    ) {
      throw new Error("Question marks must be greater than zero.");
    }

    question.setQuestionText(text);
    question.setCorrectAnswer(correctAnswer);

    if (marks !== undefined) {
      question.setMarks(marks);
    }

    this.saveChanges();

    return question;
  }

  // Delete a True/False question.
  delete(id: number): void {
    if (!this.questions.has(id)) {
      throw new Error("True/False question not found.");
    }

    this.questions.delete(id);

    this.saveChanges();
  }
}