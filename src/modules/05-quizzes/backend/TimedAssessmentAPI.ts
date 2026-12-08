import { Router } from "./miniExpress";
import { QuizManager } from "./QuizManager";
import { QuizSettingsManager } from "./QuizSettingsManager";
import { MultipleChoiceQuestionManager } from "./MultipleChoiceQuestionManager";
import { TrueFalseQuestionManager } from "./TrueFalseQuestionManager";
import { AssessmentSubmissionManager } from "./AssessmentSubmissionManager";
import { AssessmentTimerManager } from "./AssessmentTimerManager";
import { AssessmentAvailability } from "./AssessmentAvailability";
import type { AssessmentAttemptRules, StudentAnswer } from "./AssessmentSubmission";

export function createTimedAssessmentRouter(
  quizzes: QuizManager,
  settings: QuizSettingsManager,
  multipleChoice: MultipleChoiceQuestionManager,
  trueFalse: TrueFalseQuestionManager,
  submissions: AssessmentSubmissionManager,
  timers: AssessmentTimerManager
) {
  const router = Router();

  function getQuestions(quizId: number) {
    const quiz = quizzes.getQuizByID(quizId);
    if (!quiz) throw new Error("Quiz not found.");

    const mc = multipleChoice.getQuestionsForQuiz(quiz).map(question => ({
      id: question.id,
      type: "multiple-choice" as const,
      text: question.text,
      options: question.options,
      correctAnswer: question.correctIndex,
      marks: question.marks,
    }));

    const tf = trueFalse.getQuestionsForQuiz(quizId).map(question => ({
      id: question.getQuestionId(),
      type: "true-false" as const,
      text: question.getQuestionText(),
      options: ["True", "False"],
      correctAnswer: question.getCorrectAnswer(),
      marks: question.getMarks(),
    }));

    return [...mc, ...tf];
  }

  function findSubmission(quizId: number, studentId: string) {
    return submissions.getSubmission(quizId, studentId.trim());
  }

  function getAttemptRules(quizId: number): AssessmentAttemptRules {
    const configured = settings.getSettings(quizId);
    return {
      assessmentMode: configured.getAssessmentMode(),
      allowBackwardNavigation: configured.getAllowBackwardNavigation(),
      questionsPerPage: configured.getQuestionsPerPage(),
      shuffleQuestions: configured.getShuffleQuestions(),
    };
  }

  function getOrderedQuestions(quizId: number, studentId: string) {
    return submissions.getOrderedQuestions(quizId, studentId, getQuestions(quizId));
  }

  // Existing attempts keep their original settings and order. Upgrading old
  // submissions does not shuffle or discard their previously saved answers.
  function ensureAttemptMetadata(quizId: number, studentId: string) {
    return submissions.startAssessment(quizId, studentId, getQuestions(quizId));
  }

  function checkTimer(quizId: number, studentId: string) {
    const attempt = findSubmission(quizId, studentId);
    if (!attempt) throw new Error("Assessment has not been started.");

    ensureAttemptMetadata(quizId, studentId);

    timers.start(
      quizId,
      attempt.id,
      studentId,
      settings.getSettings(quizId),
      new Date(attempt.startedAt)
    );

    const timer = timers.getStatus(quizId, attempt.id, studentId);
    if (timer.expired && attempt.status === "in-progress") {
      const submitted = submissions.submitAssessment(
        quizId,
        studentId,
        getOrderedQuestions(quizId, studentId),
        settings.getSettings(quizId).getPassingScore()
      );
      return { ...submitted, timer };
    }

    return { ...attempt, timer };
  }

  function processExpired() {
    for (const attempt of submissions.getAllSubmissions()) {
      if (attempt.status !== "in-progress") continue;
      try {
        checkTimer(attempt.quizId, attempt.studentId);
      } catch (error) {
        console.error("Timed assessment processing failed:", error);
      }
    }
  }

  router.get("/api/quizzes/:id/assessment", (req, res) => {
    const quizId = Number(req.params.id);
    const quiz = quizzes.getQuizByID(quizId);
    if (!quiz) {
      res.status(404).json({ error: "Quiz not found." });
      return;
    }

    const studentId = req.query.studentId;
    const existing = typeof studentId === "string"
      ? findSubmission(quizId, studentId)
      : undefined;

    const availability = AssessmentAvailability.check(settings.getSettings(quizId));
    if (!availability.available && !existing) {
      res.status(403).json({ error: availability.message });
      return;
    }

    try {
      if (existing && typeof studentId === "string") {
        ensureAttemptMetadata(quizId, studentId);
      }
      const questions = existing && typeof studentId === "string"
        ? getOrderedQuestions(quizId, studentId)
        : getQuestions(quizId);

      // Never expose correctAnswer in the student-facing assessment payload.
      res.set("Cache-Control", "no-store");
      res.json({
        id: quizId,
        title: quiz.getTitle(),
        description: quiz.getDescription(),
        questions: questions.map(question => ({
          id: question.id,
          type: question.type,
          text: question.text,
          options: question.options,
          marks: question.marks,
        })),
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to load assessment." });
    }
  });

  router.post("/api/quizzes/:id/assessment/start", (req, res) => {
    const quizId = Number(req.params.id);
    const { studentId } = req.body ?? {};
    if (typeof studentId !== "string" || !studentId.trim()) {
      res.status(400).json({ error: "Invalid student ID." });
      return;
    }
    if (!quizzes.getQuizByID(quizId)) {
      res.status(404).json({ error: "Quiz not found." });
      return;
    }

    try {
      const existing = findSubmission(quizId, studentId);
      if (!existing) {
        const availability = AssessmentAvailability.check(settings.getSettings(quizId));
        if (!availability.available) {
          res.status(403).json({ error: availability.message });
          return;
        }
        const questions = getQuestions(quizId);
        if (questions.length === 0) {
          res.status(400).json({ error: "Assessment has no questions." });
          return;
        }
        submissions.startAssessment(quizId, studentId.trim(), questions, getAttemptRules(quizId));
      } else {
        ensureAttemptMetadata(quizId, studentId.trim());
      }

      res.set("Cache-Control", "no-store");
      res.json(checkTimer(quizId, studentId.trim()));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to start assessment." });
    }
  });

  router.get("/api/quizzes/:id/assessment/status", (req, res) => {
    const quizId = Number(req.params.id);
    const studentId = req.query.studentId;
    if (typeof studentId !== "string" || !studentId.trim()) {
      res.status(400).json({ error: "Invalid student ID." });
      return;
    }
    try {
      res.set("Cache-Control", "no-store");
      res.json(checkTimer(quizId, studentId.trim()));
    } catch (error) {
      res.status(404).json({ error: error instanceof Error ? error.message : "Assessment not found." });
    }
  });

  // Persist the active page. Restricted attempts cannot navigate backwards.
  router.put("/api/quizzes/:id/assessment/page", (req, res) => {
    const quizId = Number(req.params.id);
    const { studentId, page } = req.body ?? {};
    if (typeof studentId !== "string" || !studentId.trim() || !Number.isSafeInteger(page)) {
      res.status(400).json({ error: "Invalid assessment page." });
      return;
    }
    try {
      const current = checkTimer(quizId, studentId.trim());
      if (current.status === "submitted" || current.timer.expired) {
        res.status(403).json({ error: "Assessment is no longer editable." });
        return;
      }
      const updated = submissions.setCurrentPage(
        quizId, studentId.trim(), page, getOrderedQuestions(quizId, studentId.trim()).length
      );
      res.set("Cache-Control", "no-store");
      res.json({ ...updated, timer: current.timer });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to change page." });
    }
  });

  router.put("/api/quizzes/:id/assessment/answer", (req, res) => {
    const quizId = Number(req.params.id);
    const { studentId, questionId, type, answer } = req.body ?? {};
    if (
      typeof studentId !== "string" || !studentId.trim() ||
      !Number.isSafeInteger(questionId) ||
      (type !== "multiple-choice" && type !== "true-false")
    ) {
      res.status(400).json({ error: "Invalid answer." });
      return;
    }
    try {
      const current = checkTimer(quizId, studentId.trim());
      if (current.timer.expired || current.status === "submitted") {
        res.status(403).json({ error: "Assessment is no longer editable." });
        return;
      }
      const studentAnswer: StudentAnswer = { questionId, type, answer };
      const saved = submissions.saveAnswer(
        quizId, studentId.trim(), studentAnswer, getOrderedQuestions(quizId, studentId.trim())
      );
      res.set("Cache-Control", "no-store");
      res.json({ ...saved, timer: current.timer });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to save answer." });
    }
  });

  router.post("/api/quizzes/:id/assessment/submit", (req, res) => {
    const quizId = Number(req.params.id);
    const { studentId } = req.body ?? {};
    if (typeof studentId !== "string" || !studentId.trim()) {
      res.status(400).json({ error: "Invalid student ID." });
      return;
    }
    try {
      const current = checkTimer(quizId, studentId.trim());
      if (current.status === "submitted") {
        res.set("Cache-Control", "no-store");
        res.json(current);
        return;
      }
      const submitted = submissions.submitAssessment(
        quizId, studentId.trim(), getOrderedQuestions(quizId, studentId.trim()),
        settings.getSettings(quizId).getPassingScore()
      );
      res.set("Cache-Control", "no-store");
      res.json({ ...submitted, timer: current.timer });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to submit assessment." });
    }
  });

  // Student explicitly exits. Open-book attempts remain resumable; strict
  // attempts are immediately graded using all answers saved so far.
  router.post("/api/quizzes/:id/assessment/leave", (req, res) => {
    const quizId = Number(req.params.id);
    const { studentId } = req.body ?? {};
    if (typeof studentId !== "string" || !studentId.trim()) {
      res.status(400).json({ error: "Invalid student ID." });
      return;
    }
    try {
      const current = checkTimer(quizId, studentId.trim());
      if (current.status === "submitted") {
        res.set("Cache-Control", "no-store");
        res.json(current);
        return;
      }
      const attemptRules = current.attemptRules ?? getAttemptRules(quizId);
      if (attemptRules.assessmentMode === "open") {
        res.set("Cache-Control", "no-store");
        res.json(current);
        return;
      }
      const submitted = submissions.submitAssessment(
        quizId, studentId.trim(), getOrderedQuestions(quizId, studentId.trim()),
        settings.getSettings(quizId).getPassingScore()
      );
      res.set("Cache-Control", "no-store");
      res.json({ ...submitted, timer: current.timer });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to exit assessment." });
    }
  });

  return { router, processExpired };
}
