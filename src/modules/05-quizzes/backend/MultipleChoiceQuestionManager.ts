
import { MultipleChoiceQuestion } from "./MultipleChoiceQuestion";
import { MultipleChoiceQuestionStorage } from "./MultipleChoiceQuestionStorage";
import { Quiz } from "./Quiz";

export class MultipleChoiceQuestionManager {
  private questions = new Map<number, MultipleChoiceQuestion>();
  private quizQuestions = new Map<number, number[]>();
  private nextId = 1;

  constructor(
    private readonly storage?: MultipleChoiceQuestionStorage
  ) {
    // Load previously saved questions when storage is provided.
    if (this.storage) {
      const saved = this.storage.load();

      for (const record of saved.questions) {
const question = new MultipleChoiceQuestion(
    record.id,
    record.text,
    [...record.options],
    record.correctIndex,
    record.marks ?? 1
);
        this.questions.set(question.id, question);
      }

      for (const [quizId, questionIds] of Object.entries(
        saved.quizQuestions
      )) {
        this.quizQuestions.set(
          Number(quizId),
          [...questionIds]
        );
      }

      // Continue numbering after the highest saved ID.
      if (this.questions.size > 0) {
        this.nextId =
          Math.max(...this.questions.keys()) + 1;
      }
    }
  }

  // Save questions and quiz associations to JSON.
  private saveChanges(): void {
    if (!this.storage) {
      return;
    }

 const questions = [...this.questions.values()].map(
    (question) => ({
        id: question.id,
        text: question.text,
        options: [...question.options],
        correctIndex: question.correctIndex,
        marks: question.marks
    })
);

    const quizQuestions: Record<string, number[]> = {};

    for (const [quizId, ids] of this.quizQuestions) {
      quizQuestions[String(quizId)] = [...ids];
    }

    this.storage.save({
      questions,
      quizQuestions
    });
  }

  /** Creates a question with an auto-generated unique ID. */
  create(
    text: string,
    options: string[],
    correctIndex: number,
    marks: number = 1
): MultipleChoiceQuestion {

    const question = new MultipleChoiceQuestion(
        this.nextId,
        text,
        [...options],
        correctIndex,
        marks
    );

    this.questions.set(question.id, question);
    this.nextId++;

    this.saveChanges();

    return question;
}
  getById(id: number): MultipleChoiceQuestion | undefined {
    return this.questions.get(id);
  }

  getAll(): MultipleChoiceQuestion[] {
    return [...this.questions.values()];
  }

  /** Updates a question without changing its ID or quiz links. */
  update(
    id: number,
    text: string,
    options: string[],
    correctIndex: number,
    marks?: number
): MultipleChoiceQuestion {

    const existing = this.requireQuestion(id);

    const updated = new MultipleChoiceQuestion(
        id,
        text,
        [...options],
        correctIndex,
        marks ?? existing.marks
    );

    this.questions.set(id, updated);

    this.saveChanges();

    return updated;
}

  /** Deletes a question and removes its quiz associations. */
  delete(id: number): void {
    this.requireQuestion(id);

    this.questions.delete(id);

    for (const [quizId, ids] of this.quizQuestions) {
      this.quizQuestions.set(
        quizId,
        ids.filter((questionId) => questionId !== id)
      );
    }

    this.saveChanges();
  }

  /** Attaches an existing question to a quiz. */
  addToQuiz(quiz: Quiz, questionId: number): void {
    this.requireQuestion(questionId);

    const quizId = quiz.getQuizID();
    const ids = this.quizQuestions.get(quizId) ?? [];

    if (ids.includes(questionId)) {
      throw new Error("Question is already in this quiz.");
    }

    this.quizQuestions.set(quizId, [...ids, questionId]);

    this.saveChanges();
  }

  /** Removes a question from a quiz without deleting it. */
  removeFromQuiz(quiz: Quiz, questionId: number): void {
    const quizId = quiz.getQuizID();
    const ids = this.quizQuestions.get(quizId) ?? [];

    if (!ids.includes(questionId)) {
      throw new Error("Question is not in this quiz.");
    }

    this.quizQuestions.set(
      quizId,
      ids.filter((id) => id !== questionId)
    );

    this.saveChanges();
  }

  /** Returns questions in their saved quiz order. */
  getQuestionsForQuiz(quiz: Quiz): MultipleChoiceQuestion[] {
    const ids =
      this.quizQuestions.get(quiz.getQuizID()) ?? [];

    const result: MultipleChoiceQuestion[] = [];

    for (const id of ids) {
      const question = this.questions.get(id);

      if (question) {
        result.push(question);
      }
    }

    return result;
  }

  /** Moves a question within a quiz (0-based position). */
  moveInQuiz(
    quiz: Quiz,
    questionId: number,
    newPosition: number
  ): void {
    const quizId = quiz.getQuizID();
    const ids = [...(this.quizQuestions.get(quizId) ?? [])];

    const current = ids.indexOf(questionId);

    if (current === -1) {
      throw new Error("Question is not in this quiz.");
    }

    if (
      !Number.isInteger(newPosition) ||
      newPosition < 0 ||
      newPosition >= ids.length
    ) {
      throw new Error("New position is out of range.");
    }

    ids.splice(current, 1);
    ids.splice(newPosition, 0, questionId);

    this.quizQuestions.set(quizId, ids);

    this.saveChanges();
  }

  private requireQuestion(id: number): MultipleChoiceQuestion {
    const question = this.questions.get(id);

    if (!question) {
      throw new Error(`Question ${id} not found.`);
    }

    return question;
  }
}
