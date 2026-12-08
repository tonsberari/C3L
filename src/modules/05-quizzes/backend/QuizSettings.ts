export type AssessmentMode = "open" | "strict";

export class QuizSettings {
  private quizID: number;
  private timeLimitMinutes: number;
  private maxAttempts: number;
  private passingScore: number;
  private startDate: Date | null;
  private endDate: Date | null;

  // Final Sprint assessment controls
  private assessmentMode: AssessmentMode;
  private allowBackwardNavigation: boolean;
  private questionsPerPage: number;
  private shuffleQuestions: boolean;

  constructor(quizID: number) {
    if (!Number.isInteger(quizID) || quizID <= 0) {
      throw new Error("Quiz ID must be a positive integer.");
    }

    this.quizID = quizID;
    this.timeLimitMinutes = 60;
    this.maxAttempts = 1;
    this.passingScore = 50;
    this.startDate = null;
    this.endDate = null;

    // Existing quizzes retain flexible behaviour by default.
    this.assessmentMode = "open";
    this.allowBackwardNavigation = true;
    this.questionsPerPage = 5;
    this.shuffleQuestions = false;
  }

  getQuizID(): number {
    return this.quizID;
  }

  setTimeLimit(minutes: number): void {
    if (!Number.isInteger(minutes) || minutes <= 0) {
      throw new Error("Time limit must be a positive integer.");
    }

    this.timeLimitMinutes = minutes;
  }

  getTimeLimit(): number {
    return this.timeLimitMinutes;
  }

  setMaxAttempts(attempts: number): void {
    if (!Number.isInteger(attempts) || attempts <= 0) {
      throw new Error("Maximum attempts must be a positive integer.");
    }

    this.maxAttempts = attempts;
  }

  getMaxAttempts(): number {
    return this.maxAttempts;
  }

  setPassingScore(score: number): void {
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw new Error("Passing score must be between 0 and 100.");
    }

    this.passingScore = score;
  }

  getPassingScore(): number {
    return this.passingScore;
  }

  setAvailabilityDates(
    startDate: Date | null,
    endDate: Date | null
  ): void {
    if (
      (startDate !== null &&
        (!(startDate instanceof Date) ||
          !Number.isFinite(startDate.getTime()))) ||
      (endDate !== null &&
        (!(endDate instanceof Date) ||
          !Number.isFinite(endDate.getTime())))
    ) {
      throw new Error("Availability dates must be valid dates.");
    }

    if (
      startDate !== null &&
      endDate !== null &&
      endDate.getTime() <= startDate.getTime()
    ) {
      throw new Error("End date must be later than start date.");
    }

    this.startDate =
      startDate === null ? null : new Date(startDate.getTime());

    this.endDate =
      endDate === null ? null : new Date(endDate.getTime());
  }

  getStartDate(): Date | null {
    return this.startDate === null
      ? null
      : new Date(this.startDate.getTime());
  }

  getEndDate(): Date | null {
    return this.endDate === null
      ? null
      : new Date(this.endDate.getTime());
  }

  // OPEN OR STRICT ASSESSMENT MODE
  setAssessmentMode(mode: AssessmentMode): void {
    if (mode !== "open" && mode !== "strict") {
      throw new Error("Assessment mode must be open or strict.");
    }

    this.assessmentMode = mode;
  }

  getAssessmentMode(): AssessmentMode {
    return this.assessmentMode;
  }

  // WHETHER STUDENTS CAN RETURN TO PREVIOUS PAGES
  setAllowBackwardNavigation(allowed: boolean): void {
    if (typeof allowed !== "boolean") {
      throw new Error("Backward navigation setting must be a boolean.");
    }

    this.allowBackwardNavigation = allowed;
  }

  getAllowBackwardNavigation(): boolean {
    return this.allowBackwardNavigation;
  }

  // MAXIMUM FIVE QUESTIONS PER PAGE
  setQuestionsPerPage(count: number): void {
    if (!Number.isInteger(count) || count < 1 || count > 5) {
      throw new Error("Questions per page must be between 1 and 5.");
    }

    this.questionsPerPage = count;
  }

  getQuestionsPerPage(): number {
    return this.questionsPerPage;
  }

  // QUESTION SHUFFLING
  setShuffleQuestions(enabled: boolean): void {
    if (typeof enabled !== "boolean") {
      throw new Error("Shuffle questions setting must be a boolean.");
    }

    this.shuffleQuestions = enabled;
  }

  getShuffleQuestions(): boolean {
    return this.shuffleQuestions;
  }
}
