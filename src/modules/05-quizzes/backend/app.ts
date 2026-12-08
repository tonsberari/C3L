import { MODULE_DATA_DIR } from "./dataPath";
import { createTimedAssessmentRouter } from "./TimedAssessmentAPI";
import { AssessmentSubmissionManager } from "./AssessmentSubmissionManager";
import { AssessmentSubmissionStorage } from "./AssessmentSubmissionStorage";
import * as assessmentPath from "path";

import { AssessmentTimerStorage } from "./AssessmentTimerStorage";
import { AssessmentAutoSubmission } from "./AssessmentAutoSubmission";
import { createAssessmentDraftRouter } from "./AssessmentDraftAPI";

import { AssessmentTimerManager } from "./AssessmentTimerManager";
import { createAssessmentTimerRouter } from "./AssessmentTimerAPI";

import express from "./miniExpress";
import type { Request, Response } from "./miniExpress";

import { Quiz } from "./Quiz";
import { QuizManager } from "./QuizManager";
import { QuizSettings } from "./QuizSettings";
import { QuizSettingsManager } from "./QuizSettingsManager";

import { MultipleChoiceQuestionManager } from "./MultipleChoiceQuestionManager";
import { TrueFalseQuestionManager } from "./TrueFalseQuestionManager";
import { CourseManagementClient } from "./CourseManagementClient";
import { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import { ShortAnswerQuestion } from "./ShortAnswerQuestion";
import { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";

import { createShortAnswerResponseRouter } from "./ShortAnswerResponseAPI";
import { createShortAnswerGradingRouter } from "./ShortAnswerGradingAPI";

function parseQuizID(value: string): number | null {
  if (!/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const id = Number(value);
  return Number.isSafeInteger(id) ? id : null;
}

function validQuizInput(body: unknown): body is {
  title: string;
  description: string;
} {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return false;
  }

  const data = body as Record<string, unknown>;

  return (
    typeof data.title === "string" &&
    data.title.trim().length > 0 &&
    typeof data.description === "string"
  );
}


// Sprint 3: Validate an optional assessment weight in a request.
// Existing requests without a weight keep the default value of 0.
function parseAssessmentWeight(body: Record<string, unknown>): number {
    const weight = body.weight === undefined ? 0 : body.weight;

    if (
        typeof weight !== "number" ||
        !Number.isFinite(weight) ||
        weight < 0 ||
        weight > 100
    ) {
        throw new Error("Assessment weight must be between 0 and 100.");
    }

    return weight;
}

function quizToJSON(quiz: Quiz) {
  return {
    id: quiz.getQuizID(),
    title: quiz.getTitle(),
    description: quiz.getDescription(),
    assessmentType: quiz.getAssessmentType(),
  };
}

function courseQuizToJSON(quiz: Quiz) {
  return { ...quizToJSON(quiz), courseId: quiz.getCourseId() };
}

function settingsToJSON(settings: QuizSettings) {
  return {
    // Existing assessment settings
    timeLimitMinutes: settings.getTimeLimit(),
    maxAttempts: settings.getMaxAttempts(),
    passingScore: settings.getPassingScore(),
    startDate: settings.getStartDate()?.toISOString() ?? null,
    endDate: settings.getEndDate()?.toISOString() ?? null,

    // Final Sprint assessment controls
    assessmentMode: settings.getAssessmentMode(),
    allowBackwardNavigation: settings.getAllowBackwardNavigation(),
    questionsPerPage: settings.getQuestionsPerPage(),
    shuffleQuestions: settings.getShuffleQuestions(),
  };
}

function shortAnswerToJSON(question: ShortAnswerQuestion) {
  return {
    id: question.getQuestionId(),
    quizId: question.getQuizId(),
    text: question.getQuestionText(),
    maxMarks: question.getMaxMarks(),
    expectedAnswer: question.getExpectedAnswer(),
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDate(value: unknown): Date | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error("Availability dates must be valid dates.");
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    throw new Error("Availability dates must be valid dates.");
  }

  return date;
}

function createSettingsFromInput(
  quizID: number,
  input: unknown
): QuizSettings {
  if (!isObject(input)) {
    throw new Error("Quiz settings must be an object.");
  }

  if (
    typeof input.timeLimitMinutes !== "number" ||
    typeof input.maxAttempts !== "number" ||
    typeof input.passingScore !== "number"
  ) {
    throw new Error("Quiz settings must contain numeric values.");
  }

  const settings = new QuizSettings(quizID);

  settings.setTimeLimit(input.timeLimitMinutes);
  settings.setMaxAttempts(input.maxAttempts);
  settings.setPassingScore(input.passingScore);

  settings.setAvailabilityDates(
    parseDate(input.startDate ?? null),
    parseDate(input.endDate ?? null)
  );
  settings.setAssessmentMode(
    input.assessmentMode === undefined
      ? "open"
      : input.assessmentMode as "open" | "strict"
  );

  settings.setAllowBackwardNavigation(
    input.allowBackwardNavigation === undefined
      ? true
      : input.allowBackwardNavigation as boolean
  );

  settings.setQuestionsPerPage(
    input.questionsPerPage === undefined
      ? 5
      : input.questionsPerPage as number
  );

  settings.setShuffleQuestions(
    input.shuffleQuestions === undefined
      ? false
      : input.shuffleQuestions as boolean
  );

  return settings;
}

export function createApp(
  quizManager: QuizManager,
  multipleChoiceManager = new MultipleChoiceQuestionManager(),
  trueFalseManager = new TrueFalseQuestionManager(),
  shortAnswerOrSubmission: ShortAnswerQuestionManager | AssessmentSubmissionManager | CourseManagementClient = new ShortAnswerQuestionManager(),
  shortAnswerResponseOrSubmission: ShortAnswerResponseManager | AssessmentSubmissionManager = new ShortAnswerResponseManager(),
  quizSettingsManager = new QuizSettingsManager(),
  submissionManager?: AssessmentSubmissionManager,
  providedCourseManagementClient?: CourseManagementClient,
) {
 const courseManagementClient = providedCourseManagementClient ??
  (typeof (shortAnswerOrSubmission as CourseManagementClient).getCourses === "function"
    ? shortAnswerOrSubmission as CourseManagementClient
    : undefined);
  const shortAnswerManager = shortAnswerOrSubmission instanceof ShortAnswerQuestionManager
    ? shortAnswerOrSubmission : new ShortAnswerQuestionManager();
  const shortAnswerResponseManager = shortAnswerResponseOrSubmission instanceof ShortAnswerResponseManager
    ? shortAnswerResponseOrSubmission : new ShortAnswerResponseManager();
  const providedSubmissionManager = submissionManager ??
    (shortAnswerOrSubmission instanceof AssessmentSubmissionManager ? shortAnswerOrSubmission : undefined) ??
    (shortAnswerResponseOrSubmission instanceof AssessmentSubmissionManager ? shortAnswerResponseOrSubmission : undefined);
  const app = express();

  app.use(express.json({ limit: "100kb" }));

  app.use(
    "/api/quizzes/:quizId/questions/short-answer/:questionId/responses",
    (req, res, next) => {
      if (req.method !== "POST") {
        next();
        return;
      }

      const { attemptId, studentId } = req.body ?? {};
      const manager = app.locals.assessmentTimerManager;

      if (!app.locals.enforceAssessmentTimer || !manager ||
          !Number.isSafeInteger(attemptId) ||
          attemptId <= 0 ||
          typeof studentId !== "string" ||
          !studentId.trim()) {
        next();
        return;
      }

      try {
        const status = manager.getStatus(
          Number(req.params.quizId),
          attemptId,
          studentId
        );

        if (status.expired) {
          res.status(403).json({
            error: "Assessment time has expired."
          });
          return;
        }
      } catch (error) {
        res.status(403).json({
          error: "Start a valid assessment attempt first."
        });
        return;
      }

      next();
    }
  );


  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      service: "LMS Quiz Management API",
    });
  });

    // Sprint 3: Retrieve courses from Module 2.
    app.get(
        "/api/course-management/courses",
        async (_req: Request, res: Response) => {
            if (!courseManagementClient) {
                res.status(503).json({
                    error: "Course Management API is not configured."
                });
                return;
            }

            try {
                const courses = await courseManagementClient.getCourses();
                res.json({ courses });
            } catch {
                res.status(502).json({
                    error: "Unable to retrieve courses from Course Management."
                });
            }
    });


  // Retrieve all quizzes
  app.get("/api/quizzes", (_req: Request, res: Response) => {
    res.json(quizManager.getAllQuizzes().map(quizToJSON));
  });

    // Sprint 3: Retrieve the total assessment weight for a course.
    app.get(
        "/api/courses/:courseId/weight",
        (req: Request, res: Response) => {
            const courseId = String(req.params.courseId).trim();

            if (courseId === "") {
                res.status(400).json({
                    error: "Invalid course ID."
                });
                return;
            }

            const totalWeight =
                quizManager.getTotalWeightByCourse(courseId);

            res.json({
                courseId,
                totalWeight,
                remainingWeight: Math.max(
                    0,
                    Math.round((100 - totalWeight) * 100) / 100
                ),
                isComplete: totalWeight === 100,
                exceedsLimit: totalWeight > 100
            });
        }
    );

    // Sprint 3: Retrieve assessments for a specific course.
    // Course IDs are supplied by Course Management (Module 2).
    app.get(
        "/api/courses/:courseId/quizzes",
        (req: Request, res: Response) => {
            const courseId = String(req.params.courseId).trim();

            if (courseId === "") {
                res.status(400).json({
                    error: "Invalid course ID."
                });
                return;
            }

            const assessments =
                quizManager.getQuizzesByCourse(courseId);

            res.json(assessments.map(courseQuizToJSON));
        }
    );


    // Sprint 3: Create an assessment inside a specific course.
    // The course ID comes from the selected course in the LMS.
    app.post(
        "/api/courses/:courseId/quizzes",
        (req: Request, res: Response) => {
            const courseId = String(req.params.courseId).trim();

            if (courseId === "") {
                res.status(400).json({
                    error: "Invalid course ID."
                });
                return;
            }

            if (!validQuizInput(req.body)) {
                res.status(400).json({
                    error: "A valid title and description are required."
                });
                return;
            }

            const body = req.body as {
                title: string;
                description: string;
                assessmentType?: unknown;
                weight?: unknown;
            };

            const assessmentType = body.assessmentType ?? "Quiz";

            if (
                assessmentType !== "Quiz" &&
                assessmentType !== "Midterm" &&
                assessmentType !== "Final Exam"
            ) {
                res.status(400).json({
                    error:
                        "Assessment type must be Quiz, Midterm, or Final Exam."
                });
                return;
            }

            let weight: number;
            try {
                weight = parseAssessmentWeight(body);
            } catch (error) {
                res.status(400).json({
                    error: error instanceof Error ? error.message : "Invalid assessment weight."
                });
                return;
            }

            try {
                const assessment = quizManager.createQuiz(
                    body.title,
                    body.description,
                    assessmentType,
                    courseId,
                    weight
                );

                res.status(201).json(courseQuizToJSON(assessment));
            } catch (error) {
                res.status(500).json({
                    error: "Unable to save assessment."
                });
            }
        }
    );


  // Retrieve one quiz
  app.get("/api/quizzes/:id", (req: Request, res: Response) => {
    const id = parseQuizID(String(req.params.id));

    if (id === null) {
      res.status(400).json({
        error: "Invalid quiz ID.",
      });
      return;
    }

    const quiz = quizManager.getQuizByID(id);

    if (!quiz) {
      res.status(404).json({
        error: "Quiz not found.",
      });
      return;
    }

    res.json(quizToJSON(quiz));
  });

  // Create quiz with optional assessment type and weight.
  app.post(
    "/api/quizzes",
    (req: Request, res: Response) => {
        if (!validQuizInput(req.body)) {
            res.status(400).json({
                error: "A valid title and description are required."
            });
            return;
        }

        // Sprint 3: Read the optional assessment type.
        const body = req.body as {
            title: string;
            description: string;
            assessmentType?: unknown;
            weight?: unknown;
        };

        const assessmentType = body.assessmentType ?? "Quiz";

        if (
            assessmentType !== "Quiz" &&
            assessmentType !== "Midterm" &&
            assessmentType !== "Final Exam"
        ) {
            res.status(400).json({
                error:
                    "Assessment type must be Quiz, Midterm, or Final Exam."
            });
            return;
        }

        let weight: number;
        try {
            weight = parseAssessmentWeight(body);
        } catch (error) {
            res.status(400).json({
                error: error instanceof Error ? error.message : "Invalid assessment weight."
            });
            return;
        }

        try {
            const quiz = quizManager.createQuiz(
                body.title,
                body.description,
                assessmentType,
                null,
                weight
            );

            res.status(201).json(quizToJSON(quiz));
        } catch {
            res.status(500).json({
                error: "Unable to save quiz."
            });
        }
    }
);



    // Sprint 3: Read the saved weight of one assessment.
    app.get(
        "/api/quizzes/:id/weight",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({ error: "Invalid quiz ID." });
                return;
            }

            const quiz = quizManager.getQuizByID(id);
            if (!quiz) {
                res.status(404).json({ error: "Quiz not found." });
                return;
            }

            res.json({ id, weight: quiz.getWeight() });
        }
    );

    // Sprint 3: Change and persist the weight of an assessment.

    // Sprint 3: Update an assessment's weight.
    app.put(
        "/api/quizzes/:id/weight",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({
                    error: "Invalid quiz ID."
                });
                return;
            }

            if (!quizManager.getQuizByID(id)) {
                res.status(404).json({
                    error: "Quiz not found."
                });
                return;
            }

            const weight: unknown = req.body?.weight;

            if (
                typeof weight !== "number" ||
                !Number.isFinite(weight) ||
                weight < 0 ||
                weight > 100
            ) {
                res.status(400).json({
                    error: "Assessment weight must be between 0 and 100."
                });
                return;
            }

            try {
                quizManager.updateWeight(id, weight);

                res.json({
                    id,
                    weight
                });
            } catch (error) {
                if (
                    error instanceof Error &&
                    error.message ===
                        "Total assessment weight cannot exceed 100%."
                ) {
                    res.status(400).json({
                        error: error.message
                    });
                    return;
                }

                res.status(500).json({
                    error: "Unable to update assessment weight."
                });
            }
        }
    );


  // Update quiz
  app.put("/api/quizzes/:id", (req: Request, res: Response) => {
    const id = parseQuizID(String(req.params.id));

    if (id === null) {
      res.status(400).json({
        error: "Invalid quiz ID.",
      });
      return;
    }

    if (!validQuizInput(req.body)) {
      res.status(400).json({
        error: "A valid title and description are required.",
      });
      return;
    }

    if (!quizManager.getQuizByID(id)) {
      res.status(404).json({
        error: "Quiz not found.",
      });
      return;
    }

    try {
      quizManager.updateQuiz(id, req.body.title, req.body.description);

      const quiz = quizManager.getQuizByID(id)!;

      res.json(quizToJSON(quiz));
    } catch {
      res.status(500).json({
        error: "Unable to update quiz.",
      });
    }
  });

  // Delete quiz and associated settings
  app.delete("/api/quizzes/:id", (req: Request, res: Response) => {
    const id = parseQuizID(String(req.params.id));

    if (id === null) {
      res.status(400).json({
        error: "Invalid quiz ID.",
      });
      return;
    }

    if (!quizManager.getQuizByID(id)) {
      res.status(404).json({
        error: "Quiz not found.",
      });
      return;
    }

    const shortAnswerQuestions = shortAnswerManager.getQuestionsForQuiz(id);

    const hasSubmittedResponses = shortAnswerQuestions.some(
      (question) =>
        shortAnswerResponseManager.getResponsesForQuestion(
          question.getQuestionId(),
        ).length > 0,
    );

    if (hasSubmittedResponses) {
      res.status(409).json({
        error: "Cannot delete a quiz with submitted short-answer responses.",
      });
      return;
    }

    try {
      quizManager.deleteQuiz(id);

      quizSettingsManager.deleteSettings(id);

      for (const question of shortAnswerQuestions) {
        shortAnswerManager.delete(question.getQuestionId());
      }

      res.status(204).send();
    } catch {
      res.status(500).json({
        error: "Unable to delete quiz.",
      });
    }
  });

  // Sprint 3 - GitHub Issue #21
  // Retrieve persistent quiz settings.
  app.get("/api/quizzes/:id/settings", (req: Request, res: Response) => {
    const id = parseQuizID(String(req.params.id));

    if (id === null) {
      res.status(400).json({
        error: "Invalid quiz ID.",
      });
      return;
    }

    if (!quizManager.getQuizByID(id)) {
      res.status(404).json({
        error: "Quiz not found.",
      });
      return;
    }

    const settings = quizSettingsManager.getSettings(id);

    res.json(settingsToJSON(settings));
  });

  // Save persistent quiz settings.
  app.put("/api/quizzes/:id/settings", (req: Request, res: Response) => {
    const id = parseQuizID(String(req.params.id));

    if (id === null) {
      res.status(400).json({
        error: "Invalid quiz ID.",
      });
      return;
    }

    if (!quizManager.getQuizByID(id)) {
      res.status(404).json({
        error: "Quiz not found.",
      });
      return;
    }

    let settings: QuizSettings;

    try {
      settings = createSettingsFromInput(id, req.body);
    } catch (error) {
      res.status(400).json({
        error:
          error instanceof Error ? error.message : "Invalid quiz settings.",
      });
      return;
    }

    try {
      const saved = quizSettingsManager.saveSettings(settings);

      res.json(settingsToJSON(saved));
    } catch {
      res.status(500).json({
        error: "Unable to save quiz settings.",
      });
    }
  });

  // Create a multiple-choice question
    app.post(
        "/api/quizzes/:id/questions/multiple-choice",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({
                    error: "Invalid quiz ID."
                });
                return;
            }

            const quiz = quizManager.getQuizByID(id);

            if (!quiz) {
                res.status(404).json({
                    error: "Quiz not found."
                });
                return;
            }

            const {
    text,
    options,
    correctIndex,
    marks = 1
} = req.body ?? {};

            if (
    typeof text !== "string" ||
    !Array.isArray(options) ||
    !options.every(
        (option: unknown) => typeof option === "string"
    ) ||
    !Number.isInteger(correctIndex) ||
    typeof marks !== "number" ||
    !Number.isFinite(marks) ||
    marks <= 0
) {
    res.status(400).json({
        error: "Invalid multiple-choice question or marks."
    });
    return;
}

            try {
const question = multipleChoiceManager.create(
    text,
    options,
    correctIndex,
    marks
);

                multipleChoiceManager.addToQuiz(quiz, question.id);

                res.status(201).json({
                    id: question.id,
                    text: question.text,
                    options: question.options,
                    correctIndex: question.correctIndex,
marks: question.marks
                });
            } catch (error) {
                res.status(400).json({
                    error:
                        error instanceof Error
                            ? error.message
                            : "Unable to create question."
                });
            }
        }
    );


    // Get all multiple-choice questions for a quiz
    app.get(
        "/api/quizzes/:id/questions/multiple-choice",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({
                    error: "Invalid quiz ID."
                });
                return;
            }

            const quiz = quizManager.getQuizByID(id);

            if (!quiz) {
                res.status(404).json({
                    error: "Quiz not found."
                });
                return;
            }

            const questions =
                multipleChoiceManager.getQuestionsForQuiz(quiz);

            res.json(
                questions.map((question) => ({
                    id: question.id,
                    text: question.text,
                    options: question.options,
                    correctIndex: question.correctIndex,
marks: question.marks
                }))
            );
        }
    );


    // Create a True/False question for an existing quiz
    app.post(
        "/api/quizzes/:id/questions/true-false",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({
                    error: "Invalid quiz ID."
                });
                return;
            }

            if (!quizManager.getQuizByID(id)) {
                res.status(404).json({
                    error: "Quiz not found."
                });
                return;
            }

const {
    text,
    correctAnswer,
    marks = 1
} = req.body ?? {};

if (
    typeof text !== "string" ||
    typeof correctAnswer !== "boolean" ||
    typeof marks !== "number" ||
    !Number.isFinite(marks) ||
    marks <= 0
) {
    res.status(400).json({
        error: "Invalid True/False question or marks."
    });
    return;
}

            try {
                const question = trueFalseManager.create(
    id,
    text,
    correctAnswer,
    marks
);

                res.status(201).json({
                    id: question.getQuestionId(),
                    quizId: question.getQuizId(),
                    text: question.getQuestionText(),
correctAnswer: question.getCorrectAnswer(),
marks: question.getMarks()                });
            } catch (error) {
                res.status(400).json({
                    error:
                        error instanceof Error
                            ? error.message
                            : "Unable to create True/False question."
                });
            }
        }
    );

    // Retrieve True/False questions belonging to a quiz
    app.get(
        "/api/quizzes/:id/questions/true-false",
        (req: Request, res: Response) => {
            const id = parseQuizID(String(req.params.id));

            if (id === null) {
                res.status(400).json({
                    error: "Invalid quiz ID."
                });
                return;
            }

            if (!quizManager.getQuizByID(id)) {
                res.status(404).json({
                    error: "Quiz not found."
                });
                return;
            }

            const questions = trueFalseManager.getQuestionsForQuiz(id);

            res.json(
                questions.map((question) => ({
                    id: question.getQuestionId(),
                    quizId: question.getQuizId(),
                    text: question.getQuestionText(),
correctAnswer: question.getCorrectAnswer(),
marks: question.getMarks()                }))
            );
        }
    );


  app.post(
    "/api/quizzes/:id/questions/short-answer",
    (req: Request, res: Response) => {
      const id = parseQuizID(String(req.params.id));

      if (id === null) {
        res.status(400).json({
          error: "Invalid quiz ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(id)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      if (!isObject(req.body)) {
        res.status(400).json({
          error: "Invalid short-answer question.",
        });
        return;
      }

      const { text, maxMarks, expectedAnswer = "" } = req.body;

      if (
        typeof text !== "string" ||
        !text.trim() ||
        typeof maxMarks !== "number" ||
        !Number.isFinite(maxMarks) ||
        maxMarks <= 0 ||
        typeof expectedAnswer !== "string"
      ) {
        res.status(400).json({
          error:
            "Valid question text and positive maximum marks are required. The expected answer must be text.",
        });
        return;
      }

      try {
        const question = shortAnswerManager.create(
          id,
          text,
          maxMarks,
          expectedAnswer,
        );

        res.status(201).json(shortAnswerToJSON(question));
      } catch {
        res.status(500).json({
          error: "Unable to create short-answer question.",
        });
      }
    },
  );

  // Retrieve short-answer questions for instructors.
  // Instructor authorization is pending integration.
  app.get(
    "/api/quizzes/:id/questions/short-answer",
    (req: Request, res: Response) => {
      const id = parseQuizID(String(req.params.id));

      if (id === null) {
        res.status(400).json({
          error: "Invalid quiz ID.",
        });
        return;
      }

      if (!quizManager.getQuizByID(id)) {
        res.status(404).json({
          error: "Quiz not found.",
        });
        return;
      }

      const questions = shortAnswerManager.getQuestionsForQuiz(id);

      res.json(questions.map(shortAnswerToJSON));
    },
  );

  // Sprint 3 - Azure Task 159
  // Student short-answer submission API.
  app.use(
    createShortAnswerResponseRouter(
      quizManager,
      shortAnswerManager,
      shortAnswerResponseManager, quizSettingsManager),
  );

  // Sprint 3 - Azure Task 160
  // Teacher grading and feedback API.
  app.use(
    createShortAnswerGradingRouter(
      quizManager,
      shortAnswerManager,
      shortAnswerResponseManager,
    ),
  );

    const timerManager = new AssessmentTimerManager(
    process.env.NODE_ENV === "test"
      ? new AssessmentTimerStorage(null)
      : new AssessmentTimerStorage()
  );
  app.locals.assessmentTimerManager = timerManager;

  const autoSubmission = new AssessmentAutoSubmission(
    timerManager,
    shortAnswerManager,
    shortAnswerResponseManager, process.env.NODE_ENV === "test" ? null : undefined);

  app.use(
    createAssessmentTimerRouter(
      quizManager,
      quizSettingsManager,
      timerManager
    )
  );

  app.use(createAssessmentDraftRouter(autoSubmission));

  app.locals.submitExpired = () =>
    autoSubmission.submitExpired();


  // Edit a True/False question.
  app.put(
    "/api/quizzes/:id/questions/true-false/:questionId",
    (req, res) => {
      const quizId = Number(req.params.id);
      const questionId = Number(req.params.questionId);
      const { text, correctAnswer, marks } = req.body ?? {};

      const question = trueFalseManager.getById(questionId);

      if (!quizManager.getQuizByID(quizId) ||
          !question ||
          question.getQuizId() !== quizId) {
        res.status(404).json({
          error: "True/False question not found."
        });
        return;
      }

      if (
        typeof text !== "string" ||
        !text.trim() ||
        typeof correctAnswer !== "boolean" ||
        (marks !== undefined && (typeof marks !== "number" || !Number.isFinite(marks) || marks <= 0))
      ) {
        res.status(400).json({
          error: "Invalid True/False question."
        });
        return;
      }

      try {
        if (marks !== undefined) question.setMarks(marks);
        const updated = trueFalseManager.update(
          questionId,
          text,
          correctAnswer
        );

        res.json({
          id: updated.getQuestionId(),
          quizId: updated.getQuizId(),
          text: updated.getQuestionText(),
          correctAnswer: updated.getCorrectAnswer(),
          marks: updated.getMarks()
        });
      } catch {
        res.status(500).json({
          error: "Unable to update question."
        });
      }
    }
  );

  // Delete a True/False question.
  app.delete(
    "/api/quizzes/:id/questions/true-false/:questionId",
    (req, res) => {
      const quizId = Number(req.params.id);
      const questionId = Number(req.params.questionId);

      const question = trueFalseManager.getById(questionId);

      if (!quizManager.getQuizByID(quizId) ||
          !question ||
          question.getQuizId() !== quizId) {
        res.status(404).json({
          error: "True/False question not found."
        });
        return;
      }

      try {
        trueFalseManager.delete(questionId);
        res.status(204).send();
      } catch {
        res.status(500).json({
          error: "Unable to delete question."
        });
      }
    }
  );
  const objectiveSubmissions = providedSubmissionManager ??
    new AssessmentSubmissionManager(
      process.env.NODE_ENV === "test"
        ? undefined
        : new AssessmentSubmissionStorage()
    );

  const objectiveTimers =
    new AssessmentTimerManager(
      new AssessmentTimerStorage(
        process.env.NODE_ENV === "test"
          ? null
          : assessmentPath.join(
              MODULE_DATA_DIR,
              "objective-assessment-timers.json"
            )
      )
    );

  const timedAssessment = createTimedAssessmentRouter(
    quizManager,
    quizSettingsManager,
    multipleChoiceManager,
    trueFalseManager,
    objectiveSubmissions,
    objectiveTimers,
    shortAnswerManager,
    shortAnswerResponseManager
  );

  app.use(timedAssessment.router);

  const processShortAnswerExpiry = app.locals.submitExpired;

  app.locals.submitExpired = () => {
    processShortAnswerExpiry();
    timedAssessment.processExpired();
  };
return app;
}
