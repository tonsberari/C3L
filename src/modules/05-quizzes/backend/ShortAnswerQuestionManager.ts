import { ShortAnswerQuestion } from "./ShortAnswerQuestion";
import { ShortAnswerQuestionStorage } from "./ShortAnswerQuestionStorage";

export class ShortAnswerQuestionManager {
  private questions = new Map<number, ShortAnswerQuestion>();
  private nextId = 1;

  constructor(private readonly storage?: ShortAnswerQuestionStorage) {
    // Load previously saved questions.
    if (this.storage) {
      const savedQuestions = this.storage.load();

      for (const record of savedQuestions) {
        const question = new ShortAnswerQuestion(
          record.id,
          record.quizId,
          record.text,
          record.maxMarks,
          record.expectedAnswer,
        );

        this.questions.set(question.getQuestionId(), question);
      }

      // Continue numbering after the highest saved ID.
      if (this.questions.size > 0) {
        this.nextId = Math.max(...this.questions.keys()) + 1;
      }
    }
  }

  // Save all short-answer questions permanently.
  private saveChanges(): void {
    if (!this.storage) {
      return;
    }

    const records = [...this.questions.values()].map((question) => ({
      id: question.getQuestionId(),
      quizId: question.getQuizId(),
      text: question.getQuestionText(),
      maxMarks: question.getMaxMarks(),
      expectedAnswer: question.getExpectedAnswer(),
    }));

    this.storage.save(records);
  }

  // Create a new short-answer question.
  create(
    quizId: number,
    text: string,
    maxMarks: number,
    expectedAnswer: string = "",
  ): ShortAnswerQuestion {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("Question text cannot be empty");
    }

    if (typeof expectedAnswer !== "string") {
      throw new Error("Expected answer must be text");
    }

    const question = new ShortAnswerQuestion(
      this.nextId,
      quizId,
      text,
      maxMarks,
      expectedAnswer,
    );

    this.questions.set(question.getQuestionId(), question);

    this.nextId++;

    this.saveChanges();

    return question;
  }

  // Retrieve a question by ID.
  getById(id: number): ShortAnswerQuestion | undefined {
    return this.questions.get(id);
  }

  // Retrieve all short-answer questions for a quiz.
  getQuestionsForQuiz(quizId: number): ShortAnswerQuestion[] {
    return [...this.questions.values()].filter(
      (question) => question.getQuizId() === quizId,
    );
  }

  // Update an existing short-answer question.
  update(
    id: number,
    text: string,
    maxMarks: number,
    expectedAnswer: string = "",
  ): ShortAnswerQuestion {
    const question = this.questions.get(id);

    if (!question) {
      throw new Error("Short-answer question not found.");
    }

    if (typeof text !== "string" || !text.trim()) {
      throw new Error("Question text cannot be empty");
    }

    if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
      throw new Error("Maximum marks must be greater than zero");
    }

    if (typeof expectedAnswer !== "string") {
      throw new Error("Expected answer must be text");
    }

    question.setQuestionText(text);
    question.setMaxMarks(maxMarks);
    question.setExpectedAnswer(expectedAnswer);

    this.saveChanges();

    return question;
  }

  // Delete an existing short-answer question.
  delete(id: number): void {
    if (!this.questions.has(id)) {
      throw new Error("Short-answer question not found.");
    }

    this.questions.delete(id);

    this.saveChanges();
  }
}
