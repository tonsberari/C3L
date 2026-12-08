import { Router } from "./miniExpress";
import { QuizManager } from "./QuizManager";
import { QuizSettingsManager } from "./QuizSettingsManager";
import { AssessmentTimerManager } from "./AssessmentTimerManager";

export function createAssessmentTimerRouter(
  quizManager: QuizManager,
  settingsManager: QuizSettingsManager,
  timerManager: AssessmentTimerManager
) {
  const router = Router();

  router.post(
    "/api/quizzes/:quizId/timer/start",
    (req, res) => {
      const quizId = Number(req.params.quizId);
      const { attemptId, studentId } = req.body ?? {};

      if (
        !Number.isSafeInteger(quizId) ||
        quizId <= 0 ||
        !Number.isSafeInteger(attemptId) ||
        attemptId <= 0 ||
        typeof studentId !== "string" ||
        !studentId.trim()
      ) {
        res.status(400).json({
          error: "Invalid assessment attempt."
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found."
        });
        return;
      }

      try {
        const settings = settingsManager.getSettings(quizId);

        const status = timerManager.start(
          quizId,
          attemptId,
          studentId,
          settings
        );

        res.set("Cache-Control", "no-store");
        res.json(status);

      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : "Unable to start assessment timer.";

        const forbidden = [
          "This assessment has not opened yet.",
          "This assessment is closed.",
          "Invalid attempt ownership."
        ].includes(message);

        res.status(forbidden ? 403 : 500).json({
          error: message
        });
      }
    }
  );

  router.get(
    "/api/quizzes/:quizId/timer/:attemptId",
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
          error: "Invalid assessment attempt."
        });
        return;
      }

      if (!quizManager.getQuizByID(quizId)) {
        res.status(404).json({
          error: "Quiz not found."
        });
        return;
      }

      try {
        const status = timerManager.getStatus(
          quizId,
          attemptId,
          studentId
        );

        res.set("Cache-Control", "no-store");
        res.json(status);

      } catch (error) {
        const message = error instanceof Error
          ? error.message
          : "Unable to retrieve timer.";

        res.status(
          message === "Assessment attempt not found." ? 404 : 500
        ).json({
          error: message
        });
      }
    }
  );

  return router;
}
