import { ShortAnswerResponse } from "./ShortAnswerResponse";
import { ShortAnswerResponseStorage } from "./ShortAnswerResponseStorage";

export class ShortAnswerResponseManager {
  private responses: Map<number, ShortAnswerResponse>;
  private nextId: number;
  private storage: ShortAnswerResponseStorage | undefined;

  constructor(storage?: ShortAnswerResponseStorage) {
    this.responses = new Map();
    this.nextId = 1;
    this.storage = storage;

    if (this.storage) {
      const records = this.storage.load();

      for (const record of records) {
        const response = new ShortAnswerResponse(
          record.responseId,
          record.attemptId,
          record.questionId,
          record.studentId,
          record.answerText,
          record.submittedAt,
          record.marksAwarded,
          record.feedback,
        );

        this.responses.set(response.getResponseId(), response);

        this.nextId = Math.max(this.nextId, response.getResponseId() + 1);
      }
    }
  }

  private saveChanges(): void {
    if (!this.storage) {
      return;
    }

    const records = this.getAllResponses().map((response) => ({
      responseId: response.getResponseId(),
      attemptId: response.getAttemptId(),
      questionId: response.getQuestionId(),
      studentId: response.getStudentId(),
      answerText: response.getAnswerText(),
      submittedAt: response.getSubmittedAt(),
      marksAwarded: response.getMarksAwarded(),
      feedback: response.getFeedback(),
    }));

    this.storage.save(records);
  }

  submitResponse(
    attemptId: number,
    questionId: number,
    studentId: string,
    answerText: string,
  ): ShortAnswerResponse {
    const response = new ShortAnswerResponse(
      this.nextId,
      attemptId,
      questionId,
      studentId,
      answerText,
    );

    const existingResponses = this.getResponsesForAttempt(attemptId);

    for (const existing of existingResponses) {
      if (existing.getStudentId() !== response.getStudentId()) {
        throw new Error("Attempt belongs to another student.");
      }

      if (existing.getQuestionId() === questionId) {
        throw new Error(
          "A response already exists for this question and attempt.",
        );
      }
    }

    this.responses.set(this.nextId, response);

    try {
      this.saveChanges();
    } catch (error) {
      this.responses.delete(this.nextId);
      throw error;
    }

    this.nextId++;

    return response;
  }

  getById(responseId: number): ShortAnswerResponse | undefined {
    return this.responses.get(responseId);
  }

  getAllResponses(): ShortAnswerResponse[] {
    return Array.from(this.responses.values());
  }

  getResponsesForAttempt(attemptId: number): ShortAnswerResponse[] {
    return this.getAllResponses().filter(
      (response) => response.getAttemptId() === attemptId,
    );
  }

  getResponsesForQuestion(questionId: number): ShortAnswerResponse[] {
    return this.getAllResponses().filter(
      (response) => response.getQuestionId() === questionId,
    );
  }

  getResponsesForStudent(studentId: string): ShortAnswerResponse[] {
    return this.getAllResponses().filter(
      (response) => response.getStudentId() === studentId.trim(),
    );
  }

  getUngradedResponses(): ShortAnswerResponse[] {
    return this.getAllResponses().filter((response) => !response.isGraded());
  }

  getGradedResponses(): ShortAnswerResponse[] {
    return this.getAllResponses().filter((response) => response.isGraded());
  }

  gradeResponse(
    responseId: number,
    marks: number,
    maxMarks: number,
    feedback: string = "",
  ): ShortAnswerResponse {
    const originalResponse = this.getById(responseId);

    if (!originalResponse) {
      throw new Error("Student response not found.");
    }

    const updatedResponse = new ShortAnswerResponse(
      originalResponse.getResponseId(),
      originalResponse.getAttemptId(),
      originalResponse.getQuestionId(),
      originalResponse.getStudentId(),
      originalResponse.getAnswerText(),
      originalResponse.getSubmittedAt(),
      originalResponse.getMarksAwarded(),
      originalResponse.getFeedback(),
    );

    updatedResponse.gradeResponse(marks, maxMarks, feedback);

    this.responses.set(responseId, updatedResponse);

    try {
      this.saveChanges();
    } catch (error) {
      this.responses.set(responseId, originalResponse);

      throw error;
    }

    return updatedResponse;
  }
}
