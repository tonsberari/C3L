export interface StudentResponse {
  studentId: string;
  answer: boolean;
}

export class TrueFalseQuestion {
  private questionId: number;
  private quizId: number;
  private questionText: string;
  private correctAnswer: boolean;
  private marks: number;
  private responses: StudentResponse[] = [];

  constructor(
    questionId: number,
    quizId: number,
    questionText: string,
    correctAnswer: boolean,
    marks: number = 1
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

    if (!Number.isFinite(marks) || marks <= 0) {
      throw new Error("Question marks must be greater than zero.");
    }

    this.questionId = questionId;
    this.quizId = quizId;
    this.questionText = questionText;
    this.correctAnswer = correctAnswer;
    this.marks = marks;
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

  getCorrectAnswer(): boolean {
    return this.correctAnswer;
  }

  // Retrieve the assigned question marks.
  getMarks(): number {
    return this.marks;
  }

  // Update the assigned question marks.
  setMarks(marks: number): void {
    if (!Number.isFinite(marks) || marks <= 0) {
      throw new Error("Question marks must be greater than zero.");
    }

    this.marks = marks;
  }

  setQuestionText(text: string): void {
    if (!text.trim()) {
      throw new Error("Question text cannot be empty");
    }

    this.questionText = text;
  }

  setCorrectAnswer(answer: boolean): void {
    this.correctAnswer = answer;
  }

  checkAnswer(studentAnswer: boolean): boolean {
    return studentAnswer === this.correctAnswer;
  }

  submitAnswer(studentId: string, answer: boolean): void {
    if (!studentId.trim()) {
      throw new Error("Student ID cannot be empty");
    }

    this.responses.push({
      studentId,
      answer,
    });
  }

  getResponses(): StudentResponse[] {
    return this.responses.map((response) => ({ ...response }));
  }
}