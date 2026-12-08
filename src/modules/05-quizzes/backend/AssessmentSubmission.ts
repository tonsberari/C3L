// Represents a student's answers and assessment submission.

export type QuestionType = "multiple-choice" | "true-false";

export interface StudentAnswer {
  questionId: number;
  type: QuestionType;
  answer: number | boolean;
}

// Stores the marks awarded for an individual question.
export interface QuestionResult {
  questionId: number;
  type: QuestionType;
  answered: boolean;
  correct: boolean;
  marksEarned: number;
  possibleMarks: number;

  // Correct answer for post-submission review.
  correctAnswer?: number | boolean;
}

// Stores the calculated assessment grade.
export interface AssessmentResult {
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  percentage: number;
  passingScore: number;
  passed: boolean;

  unansweredQuestions?: number;
  totalMarksEarned?: number;
  totalPossibleMarks?: number;

  multipleChoiceMarks?: number;
  multipleChoicePossibleMarks?: number;

  trueFalseMarks?: number;
  trueFalsePossibleMarks?: number;

  questionResults?: QuestionResult[];

  gradingStatus?: "pending" | "finalized";
}

// Identifies an individual question without exposing its answer.
export interface AssessmentQuestionReference {
  questionId: number;
  type: QuestionType;
}

// Rules captured when a student starts an attempt.
export interface AssessmentAttemptRules {
  assessmentMode: "open" | "strict";
  allowBackwardNavigation: boolean;
  questionsPerPage: number;
  shuffleQuestions: boolean;
}

export interface AssessmentSubmission {
  id: number;
  quizId: number;
  studentId: string;
  answers: StudentAnswer[];
  status: "in-progress" | "submitted";
  startedAt: string;
  updatedAt: string;
  submittedAt: string | null;
  result?: AssessmentResult | null;

  // Final Sprint: stable question order and navigation.
  // Optional to support submissions saved before this update.
  questionOrder?: AssessmentQuestionReference[];
  currentPage?: number;
  attemptRules?: AssessmentAttemptRules;
}
