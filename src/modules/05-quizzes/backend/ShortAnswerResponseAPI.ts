import { Router } from "./miniExpress";
import type { Request, Response } from "./miniExpress";

import { QuizManager } from "./QuizManager";
import { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";
import { ShortAnswerResponse } from "./ShortAnswerResponse";
import { QuizSettingsManager } from "./QuizSettingsManager";
import { AssessmentAvailability } from "./AssessmentAvailability";

function parseId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) ? id : null;
}

function responseToJSON(response: ShortAnswerResponse) {
  return {
    responseId: response.getResponseId(),
    attemptId: response.getAttemptId(),
    questionId: response.getQuestionId(),
    studentId: response.getStudentId(),
    answerText: response.getAnswerText(),
    submittedAt: response.getSubmittedAt(),
    marksAwarded: response.getMarksAwarded(),
    feedback: response.getFeedback(),
    isGraded: response.isGraded(),
  };
}

export function createShortAnswerResponseRouter(
  quizManager: QuizManager,
  questionManager: ShortAnswerQuestionManager,
  responseManager: ShortAnswerResponseManager,
  settingsManager = new QuizSettingsManager(),
) {
  const router = Router();

  // Sprint 3 - GitHub Issue #21
  // Retrieve assessment availability.
  router.get(
    "/api/quizzes/:quizId/availability",
    (req: Request, res: Response) => {
      const quizId = parseId(String(req.params.quizId));

      if (quizId === null) {
        res.status(400).json({
          error: "Invalid quiz ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      const settings = settingsManager.getSettings(quizId);

      const now = new Date();

      const availability = AssessmentAvailability.check(settings, now);

      res.set("Cache-Control", "no-store");

      res.json({
        ...availability,
        serverTime: now.toISOString(),
      });
    },
  );

  // Retrieve short-answer questions for students.
  // Expected answers are intentionally excluded.
  router.get(
    "/api/quizzes/:quizId/student/short-answer",
    (req: Request, res: Response) => {
      const quizId = parseId(String(req.params.quizId));

      if (quizId === null) {
        res.status(400).json({
          error: "Invalid quiz ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      // Enforce assessment availability on the server.
      const availability = AssessmentAvailability.check(
        settingsManager.getSettings(quizId),
      );

      res.set("Cache-Control", "no-store");

      if (!availability.available) {
        res.status(403).json({
          error: availability.message,
          ...availability,
        });
        return;
      }

      const questions = questionManager.getQuestionsForQuiz(quizId);

      res.json(
        questions.map((question) => ({
          id: question.getQuestionId(),
          quizId: question.getQuizId(),
          text: question.getQuestionText(),
          maxMarks: question.getMaxMarks(),
        })),
      );
    },
  );

  // Submit a student's written response.
  // Opening and closing dates are enforced.
  // Authenticated identity, attempt ownership and
  // individual attempt deadlines require shared integration.
  router.post(
    "/api/quizzes/:quizId/questions/short-answer/:questionId/responses",
    (req: Request, res: Response) => {
      const quizId = parseId(String(req.params.quizId));

      const questionId = parseId(String(req.params.questionId));

      if (quizId === null || questionId === null) {
        res.status(400).json({
          error: "Invalid quiz or question ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      // Prevent submissions outside the assessment window.
      const availability = AssessmentAvailability.check(
        settingsManager.getSettings(quizId),
      );

      if (!availability.available) {
        res.status(403).json({
          error: availability.message,
          ...availability,
        });
        return;
      }

      const question = questionManager.getById(questionId);

      if (!question || question.getQuizId() !== quizId) {
        res.status(404).json({
          error: "Short-answer question not found.",
        });
        return;
      }

      const body = req.body;

      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        res.status(400).json({
          error: "Invalid response data.",
        });
        return;
      }

      const { attemptId, studentId, answerText } = body;

      if (
        typeof attemptId !== "number" ||
        !Number.isSafeInteger(attemptId) ||
        attemptId <= 0
      ) {
        res.status(400).json({
          error: "Invalid attempt ID.",
        });
        return;
      }

      if (typeof studentId !== "string" || !studentId.trim()) {
        res.status(400).json({
          error: "Student ID cannot be empty.",
        });
        return;
      }

      if (typeof answerText !== "string" || !answerText.trim()) {
        res.status(400).json({
          error: "Answer text cannot be empty.",
        });
        return;
      }

      try {
        const response = responseManager.submitResponse(
          attemptId,
          questionId,
          studentId,
          answerText,
        );

        res.status(201).json(responseToJSON(response));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unable to submit response.";

        if (message === "Attempt belongs to another student.") {
          res.status(403).json({
            error: message,
          });
          return;
        }

        if (
          message === "A response already exists for this question and attempt."
        ) {
          res.status(409).json({
            error: message,
          });
          return;
        }

        res.status(500).json({
          error: "Unable to save student response.",
        });
      }
    },
  );

  return router;
}
