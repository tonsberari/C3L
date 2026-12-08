import { Router } from "./miniExpress";
import { QuizManager } from "./QuizManager";
import { QuizSettingsManager } from "./QuizSettingsManager";
import { MultipleChoiceQuestionManager } from "./MultipleChoiceQuestionManager";
import { TrueFalseQuestionManager } from "./TrueFalseQuestionManager";
import { AssessmentSubmissionManager } from "./AssessmentSubmissionManager";
import { AssessmentTimerManager } from "./AssessmentTimerManager";
import { AssessmentAvailability } from "./AssessmentAvailability";
import type { AssessmentAttemptRules, StudentAnswer } from "./AssessmentSubmission";
import type { AssessmentSubmission } from "./AssessmentSubmission";
import type { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import type { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";

// Short answers given in a timed attempt are copied into the existing
// short-answer response store so instructors grade them in "Grade Responses".
// Their attempt IDs are offset so they never collide with attempt IDs used by
// the separate short-answer form.
export const TIMED_ATTEMPT_ID_OFFSET = 1_000_000;

export function createTimedAssessmentRouter(
  quizzes: QuizManager,
  settings: QuizSettingsManager,
  multipleChoice: MultipleChoiceQuestionManager,
  trueFalse: TrueFalseQuestionManager,
  submissions: AssessmentSubmissionManager,
  timers: AssessmentTimerManager,
  shortAnswerQuestions?: ShortAnswerQuestionManager,
  shortAnswerResponses?: ShortAnswerResponseManager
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

    const sa = (shortAnswerQuestions?.getQuestionsForQuiz(quizId) ?? []).map(question => ({
      id: question.getQuestionId(),
      type: "short-answer" as const,
      text: question.getQuestionText(),
      options: [] as string[],
      marks: question.getMaxMarks(),
    }));

    return [...mc, ...tf, ...sa];
  }

  // Instructor marks and feedback for this attempt's short answers, by question ID.
  function manualGradesFor(attempt: AssessmentSubmission) {
    const marks = new Map<number, number>();
    const feedback = new Map<number, string>();
    if (!shortAnswerResponses) return { marks, feedback };
    for (const response of shortAnswerResponses.getResponsesForAttempt(
      attempt.id + TIMED_ATTEMPT_ID_OFFSET
    )) {
      const awarded = response.getMarksAwarded();
      if (awarded === null) continue;
      marks.set(response.getQuestionId(), awarded);
      if (response.getFeedback().trim()) {
        feedback.set(response.getQuestionId(), response.getFeedback().trim());
      }
    }
    return { marks, feedback };
  }

  // Hand the attempt's short answers to the instructor grading queue.
  function recordShortAnswers(attempt: AssessmentSubmission): void {
    if (!shortAnswerResponses) return;
    const attemptId = attempt.id + TIMED_ATTEMPT_ID_OFFSET;
    const existing = new Set(
      shortAnswerResponses.getResponsesForAttempt(attemptId).map(r => r.getQuestionId())
    );
    for (const answer of attempt.answers) {
      if (answer.type !== "short-answer" || typeof answer.answer !== "string") continue;
      if (existing.has(answer.questionId)) continue;
      try {
        shortAnswerResponses.submitResponse(
          attemptId, answer.questionId, attempt.studentId, answer.answer
        );
      } catch (error) {
        console.error("Could not record short answer for grading:", error);
      }
    }
  }

  // Every way an attempt can be submitted (button, leave, timer) goes through here.
  function submitAttempt(quizId: number, studentId: string): AssessmentSubmission {
    const submitted = submissions.submitAssessment(
      quizId,
      studentId,
      getOrderedQuestions(quizId, studentId),
      settings.getSettings(quizId).getPassingScore()
    );
    recordShortAnswers(submitted);
    return submitted;
  }

  // Picks up instructor grades and feedback for short answers after submission.
  function refreshManualGrades(quizId: number, studentId: string): void {
    const attempt = findSubmission(quizId, studentId);
    if (attempt?.status !== "submitted") return;
    if (!attempt.result?.questionResults?.some(item => item.type === "short-answer")) return;
    try {
      const grades = manualGradesFor(attempt);
      submissions.applyManualGrades(
        quizId,
        studentId,
        getOrderedQuestions(quizId, studentId),
        settings.getSettings(quizId).getPassingScore(),
        grades.marks,
        grades.feedback
      );
    } catch (error) {
      console.error("Could not apply short-answer grades:", error);
    }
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
    refreshManualGrades(quizId, studentId);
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
      const submitted = submitAttempt(quizId, studentId);
      return { ...submitted, timer };
    }

    return { ...attempt, timer };
  }

  function processExpired() {
    for (const attempt of submissions.getAllSubmissions()) {
      if (attempt.status !== "in-progress") continue;
      // An attempt whose quiz was deleted can never be submitted: skip it
      // instead of logging the same error every second.
      if (!quizzes.getQuizByID(attempt.quizId)) continue;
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
      (type !== "multiple-choice" && type !== "true-false" && type !== "short-answer")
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
      const submitted = submitAttempt(quizId, studentId.trim());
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
      const submitted = submitAttempt(quizId, studentId.trim());
      res.set("Cache-Control", "no-store");
      res.json({ ...submitted, timer: current.timer });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "Unable to exit assessment." });
    }
  });

  return { router, processExpired };
}
