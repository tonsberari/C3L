import { Router } from "./miniExpress";
import type { Request, Response } from "./miniExpress";

import { QuizManager } from "./QuizManager";
import { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";
import { ShortAnswerResponse } from "./ShortAnswerResponse";
import { ShortAnswerQuestion } from "./ShortAnswerQuestion";

function parseId(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);

  return Number.isSafeInteger(id) ? id : null;
}

function gradingResponseToJSON(
  response: ShortAnswerResponse,
  question: ShortAnswerQuestion,
) {
  return {
    responseId: response.getResponseId(),
    attemptId: response.getAttemptId(),
    questionId: response.getQuestionId(),
    quizId: question.getQuizId(),
    studentId: response.getStudentId(),
    questionText: question.getQuestionText(),
    expectedAnswer: question.getExpectedAnswer(),
    maxMarks: question.getMaxMarks(),
    answerText: response.getAnswerText(),
    submittedAt: response.getSubmittedAt(),
    marksAwarded: response.getMarksAwarded(),
    feedback: response.getFeedback(),
    isGraded: response.isGraded(),
  };
}

export function createShortAnswerGradingRouter(
  quizManager: QuizManager,
  questionManager: ShortAnswerQuestionManager,
  responseManager: ShortAnswerResponseManager,
) {
  const router = Router();

  // Development instructor endpoints.
  // Teacher authentication and course authorization
  // must be enforced before deployment.

  // Retrieve submitted responses for a specific quiz.
  router.get(
    "/api/quizzes/:quizId/short-answer/grading",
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

      const questions = questionManager.getQuestionsForQuiz(quizId);

      const responses = questions.flatMap((question) =>
        responseManager
          .getResponsesForQuestion(question.getQuestionId())
          .map((response) => gradingResponseToJSON(response, question)),
      );

      res.json(responses);
    },
  );

  // Award or update marks and teacher feedback.
  router.put(
    "/api/quizzes/:quizId/short-answer/grading/:responseId",
    (req: Request, res: Response) => {
      const quizId = parseId(String(req.params.quizId));

      const responseId = parseId(String(req.params.responseId));

      if (quizId === null || responseId === null) {
        res.status(400).json({
          error: "Invalid quiz or response ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      const studentResponse = responseManager.getById(responseId);

      if (!studentResponse) {
        res.status(404).json({
          error: "Student response not found.",
        });
        return;
      }

      const question = questionManager.getById(studentResponse.getQuestionId());

      if (!question || question.getQuizId() !== quizId) {
        res.status(404).json({
          error: "Response does not belong to this quiz.",
        });
        return;
      }

      const body = req.body;

      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        res.status(400).json({
          error: "Invalid grading data.",
        });
        return;
      }

      const { marksAwarded, feedback = "" } = body;

      if (
        typeof marksAwarded !== "number" ||
        !Number.isFinite(marksAwarded) ||
        marksAwarded < 0
      ) {
        res.status(400).json({
          error: "Awarded marks must be a non-negative number.",
        });
        return;
      }

      const maxMarks = question.getMaxMarks();

      if (marksAwarded > maxMarks) {
        res.status(400).json({
          error: "Awarded marks cannot exceed maximum marks.",
        });
        return;
      }

      if (typeof feedback !== "string") {
        res.status(400).json({
          error: "Invalid teacher feedback.",
        });
        return;
      }

      try {
        const gradedResponse = responseManager.gradeResponse(
          responseId,
          marksAwarded,
          maxMarks,
          feedback,
        );

        res.json(gradingResponseToJSON(gradedResponse, question));
      } catch {
        res.status(500).json({
          error: "Unable to save grade.",
        });
      }
    },
  );

  return router;
}
