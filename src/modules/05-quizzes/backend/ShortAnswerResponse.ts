export class ShortAnswerResponse {
  private responseId: number;
  private attemptId: number;
  private questionId: number;
  private studentId: string;
  private answerText: string;
  private submittedAt: string;
  private marksAwarded: number | null;
  private feedback: string;

  constructor(
    responseId: number,
    attemptId: number,
    questionId: number,
    studentId: string,
    answerText: string,
    submittedAt: string = new Date().toISOString(),
    marksAwarded: number | null = null,
    feedback: string = "",
  ) {
    if (!Number.isSafeInteger(responseId) || responseId <= 0) {
      throw new Error("Invalid response ID.");
    }

    if (!Number.isSafeInteger(attemptId) || attemptId <= 0) {
      throw new Error("Invalid attempt ID.");
    }

    if (!Number.isSafeInteger(questionId) || questionId <= 0) {
      throw new Error("Invalid question ID.");
    }

    if (typeof studentId !== "string" || !studentId.trim()) {
      throw new Error("Student ID cannot be empty.");
    }

    if (typeof answerText !== "string" || !answerText.trim()) {
      throw new Error("Answer text cannot be empty.");
    }

    if (
      typeof submittedAt !== "string" ||
      Number.isNaN(Date.parse(submittedAt))
    ) {
      throw new Error("Invalid submission timestamp.");
    }

    if (
      marksAwarded !== null &&
      (typeof marksAwarded !== "number" ||
        !Number.isFinite(marksAwarded) ||
        marksAwarded < 0)
    ) {
      throw new Error("Invalid awarded marks.");
    }

    if (typeof feedback !== "string") {
      throw new Error("Invalid teacher feedback.");
    }

    this.responseId = responseId;
    this.attemptId = attemptId;
    this.questionId = questionId;
    this.studentId = studentId.trim();
    this.answerText = answerText.trim();
    this.submittedAt = submittedAt;
    this.marksAwarded = marksAwarded;
    this.feedback = feedback;
  }

  getResponseId(): number {
    return this.responseId;
  }

  getAttemptId(): number {
    return this.attemptId;
  }

  getQuestionId(): number {
    return this.questionId;
  }

  getStudentId(): string {
    return this.studentId;
  }

  getAnswerText(): string {
    return this.answerText;
  }

  getSubmittedAt(): string {
    return this.submittedAt;
  }

  getMarksAwarded(): number | null {
    return this.marksAwarded;
  }

  getFeedback(): string {
    return this.feedback;
  }

  isGraded(): boolean {
    return this.marksAwarded !== null;
  }

  gradeResponse(marks: number, maxMarks: number, feedback: string = ""): void {
    if (
      typeof maxMarks !== "number" ||
      !Number.isFinite(maxMarks) ||
      maxMarks <= 0
    ) {
      throw new Error("Invalid maximum marks.");
    }

    if (typeof marks !== "number" || !Number.isFinite(marks) || marks < 0) {
      throw new Error("Awarded marks must be a non-negative number.");
    }

    if (marks > maxMarks) {
      throw new Error("Awarded marks cannot exceed maximum marks.");
    }

    if (typeof feedback !== "string") {
      throw new Error("Invalid teacher feedback.");
    }

    this.marksAwarded = marks;
    this.feedback = feedback.trim();
  }
}
