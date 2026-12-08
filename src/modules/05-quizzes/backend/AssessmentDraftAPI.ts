import { Router } from "./miniExpress";
import { AssessmentAutoSubmission } from "./AssessmentAutoSubmission";

export function createAssessmentDraftRouter(
  service: AssessmentAutoSubmission
) {
  const router = Router();

  router.put(
    "/api/quizzes/:quizId/timer/:attemptId/draft",
    (req, res) => {
      const quizId = Number(req.params.quizId);
      const attemptId = Number(req.params.attemptId);

      const {
        studentId,
        questionId,
        answerText
      } = req.body ?? {};

      if (
        !Number.isSafeInteger(quizId) ||
        quizId <= 0 ||
        !Number.isSafeInteger(attemptId) ||
        attemptId <= 0 ||
        !Number.isSafeInteger(questionId) ||
        questionId <= 0 ||
        typeof studentId !== "string" ||
        !studentId.trim() ||
        typeof answerText !== "string"
      ) {
        res.status(400).json({
          error: "Invalid draft."
        });
        return;
      }

      try {
        service.submitExpired();

        service.saveDraft({
          quizId,
          attemptId,
          studentId,
          questionId,
          answerText
        });

        res.json({ saved: true });
      } catch (error) {
        res.status(400).json({
          error: error instanceof Error
            ? error.message
            : "Unable to save draft."
        });
      }
    }
  );

  router.get(
    "/api/quizzes/:quizId/timer/:attemptId/drafts",
    (req, res) => {
      const quizId = Number(req.params.quizId);
      const attemptId = Number(req.params.attemptId);
      const studentId = req.query.studentId;

      if (
        !Number.isSafeInteger(quizId) ||
        quizId <= 0 ||
        !Number.isSafeInteger(attemptId) ||
        attemptId <= 0 ||
        typeof studentId !== "string" ||
        !studentId.trim()
      ) {
        res.status(400).json({
          error: "Invalid attempt."
        });
        return;
      }

      try {
        service.submitExpired();

        res.set("Cache-Control", "no-store");

        res.json(service.getDrafts(
          quizId,
          attemptId,
          studentId
        ));
      } catch (error) {
        res.status(400).json({
          error: error instanceof Error
            ? error.message
            : "Unable to retrieve drafts."
        });
      }
    }
  );

  return router;
}
