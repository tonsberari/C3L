import { createApp } from "./app";
import { QuizManager } from "./QuizManager";
import { QuizStorage } from "./QuizStorage";
import { MultipleChoiceQuestionManager } from "./MultipleChoiceQuestionManager";
import { MultipleChoiceQuestionStorage } from "./MultipleChoiceQuestionStorage";
import { TrueFalseQuestionManager } from "./TrueFalseQuestionManager";
import { TrueFalseQuestionStorage } from "./TrueFalseQuestionStorage";
import { ShortAnswerQuestionManager } from "./ShortAnswerQuestionManager";
import { ShortAnswerQuestionStorage } from "./ShortAnswerQuestionStorage";
import { ShortAnswerResponseManager } from "./ShortAnswerResponseManager";
import { ShortAnswerResponseStorage } from "./ShortAnswerResponseStorage";
import { QuizSettingsManager } from "./QuizSettingsManager";
import { QuizSettingsStorage } from "./QuizSettingsStorage";
import { AssessmentSubmissionManager } from "./AssessmentSubmissionManager";
import { AssessmentSubmissionStorage } from "./AssessmentSubmissionStorage";
import { CourseManagementClient } from "./CourseManagementClient";

const PORT = 3001;
const courseManagementApiUrl = process.env.COURSE_MANAGEMENT_API_URL ?? "";
const courseManagementClient = courseManagementApiUrl.trim()
  ? new CourseManagementClient(courseManagementApiUrl)
  : undefined;

const quizManager = new QuizManager(new QuizStorage());
const multipleChoiceManager = new MultipleChoiceQuestionManager(
  new MultipleChoiceQuestionStorage()
);
const trueFalseManager = new TrueFalseQuestionManager(
  new TrueFalseQuestionStorage()
);
const shortAnswerManager = new ShortAnswerQuestionManager(
  new ShortAnswerQuestionStorage()
);
const shortAnswerResponseManager = new ShortAnswerResponseManager(
  new ShortAnswerResponseStorage()
);
const quizSettingsManager = new QuizSettingsManager(
  new QuizSettingsStorage()
);
const submissionManager = new AssessmentSubmissionManager(
  new AssessmentSubmissionStorage()
);

const app = createApp(
  quizManager,
  multipleChoiceManager,
  trueFalseManager,
  shortAnswerManager,
  shortAnswerResponseManager,
  quizSettingsManager,
  submissionManager,
  courseManagementClient
);

app.locals.enforceAssessmentTimer = true;
// Optional: run the quiz API on its own (outside C3L), for example
// for the Vite dev server proxy. Inside C3L, ../index.ts serves the API instead.
//   bun src/modules/05-quizzes/backend/server.ts
Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  fetch: (request) => app.handle(request),
});
console.log(`LearnSpace API running at http://localhost:${PORT}`);

function processExpiredAssessments() {
  try {
    app.locals.submitExpired();
  } catch (error) {
    console.error("Automatic submission failed:", error);
  }
}

processExpiredAssessments();
setInterval(processExpiredAssessments, 1000).unref();