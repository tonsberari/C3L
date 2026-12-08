export class ShortAnswerQuestion {
  private questionId: number;
  private quizId: number;
  private questionText: string;
  private maxMarks: number;
  private expectedAnswer: string;

  constructor(
    questionId: number,
    quizId: number,
    questionText: string,
    maxMarks: number,
    expectedAnswer: string = "",
  ) {
    if (!Number.isInteger(questionId) || questionId <= 0) {
      throw new Error("Invalid question ID");
    }

    if (!Number.isInteger(quizId) || quizId <= 0) {
      throw new Error("Invalid quiz ID");
    }

    if (!questionText.trim()) {
      throw new Error("Question text cannot be empty");
    }

    if (!Number.isFinite(maxMarks) || maxMarks <= 0) {
      throw new Error("Maximum marks must be greater than zero");
    }

    this.questionId = questionId;
    this.quizId = quizId;
    this.questionText = questionText.trim();
    this.maxMarks = maxMarks;
    this.expectedAnswer = expectedAnswer.trim();
  }

  getQuestionId(): number {
    return this.questionId;
  }

  getQuizId(): number {
    return this.quizId;
  }

  getQuestionText(): string {
    return this.questionText;
  }

  getMaxMarks(): number {
    return this.maxMarks;
  }

  getExpectedAnswer(): string {
    return this.expectedAnswer;
  }

  setQuestionText(text: string): void {
    if (!text.trim()) {
      throw new Error("Question text cannot be empty");
    }

    this.questionText = text.trim();
  }

  setMaxMarks(marks: number): void {
    if (!Number.isFinite(marks) || marks <= 0) {
      throw new Error("Maximum marks must be greater than zero");
    }

    this.maxMarks = marks;
  }

  setExpectedAnswer(answer: string): void {
    this.expectedAnswer = answer.trim();
  }

  requiresManualGrading(): boolean {
    return true;
  }
}
