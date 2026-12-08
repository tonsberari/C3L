import { QuizSettings } from "./QuizSettings";
import { QuizSettingsStorage } from "./QuizSettingsStorage";

export class QuizSettingsManager {
  private settings: Map<number, QuizSettings>;
  private storage: QuizSettingsStorage | undefined;

  constructor(storage?: QuizSettingsStorage) {
    this.settings = new Map();
    this.storage = storage;

    if (this.storage) {
      const records = this.storage.load();

      for (const record of records) {
        const settings = new QuizSettings(record.quizId);

        settings.setTimeLimit(record.timeLimitMinutes);
        settings.setMaxAttempts(record.maxAttempts);
        settings.setPassingScore(record.passingScore);

        settings.setAvailabilityDates(
          record.startDate === null
            ? null
            : new Date(record.startDate),
          record.endDate === null
            ? null
            : new Date(record.endDate)
        );

        // Older saved records use the default values.
        settings.setAssessmentMode(
          record.assessmentMode ?? "open"
        );

        settings.setAllowBackwardNavigation(
          record.allowBackwardNavigation ?? true
        );

        settings.setQuestionsPerPage(
          record.questionsPerPage ?? 5
        );

        settings.setShuffleQuestions(
          record.shuffleQuestions ?? false
        );

        this.settings.set(record.quizId, settings);
      }
    }
  }

  private copySettings(source: QuizSettings): QuizSettings {
    const copy = new QuizSettings(source.getQuizID());

    copy.setTimeLimit(source.getTimeLimit());
    copy.setMaxAttempts(source.getMaxAttempts());
    copy.setPassingScore(source.getPassingScore());

    copy.setAvailabilityDates(
      source.getStartDate(),
      source.getEndDate()
    );

    copy.setAssessmentMode(source.getAssessmentMode());

    copy.setAllowBackwardNavigation(
      source.getAllowBackwardNavigation()
    );

    copy.setQuestionsPerPage(source.getQuestionsPerPage());

    copy.setShuffleQuestions(source.getShuffleQuestions());

    return copy;
  }

  private saveChanges(): void {
    if (!this.storage) {
      return;
    }

    const records = Array.from(this.settings.values()).map(
      (settings) => ({
        quizId: settings.getQuizID(),
        timeLimitMinutes: settings.getTimeLimit(),
        maxAttempts: settings.getMaxAttempts(),
        passingScore: settings.getPassingScore(),
        startDate:
          settings.getStartDate()?.toISOString() ?? null,
        endDate:
          settings.getEndDate()?.toISOString() ?? null,

        // Final Sprint controls
        assessmentMode: settings.getAssessmentMode(),
        allowBackwardNavigation:
          settings.getAllowBackwardNavigation(),
        questionsPerPage: settings.getQuestionsPerPage(),
        shuffleQuestions: settings.getShuffleQuestions()
      })
    );

    this.storage.save(records);
  }

  getSettings(quizId: number): QuizSettings {
    const existing = this.settings.get(quizId);

    if (existing) {
      return this.copySettings(existing);
    }

    return new QuizSettings(quizId);
  }

  saveSettings(settings: QuizSettings): QuizSettings {
    const quizId = settings.getQuizID();
    const previous = this.settings.get(quizId);
    const updated = this.copySettings(settings);

    this.settings.set(quizId, updated);

    try {
      this.saveChanges();
    } catch (error) {
      if (previous) {
        this.settings.set(quizId, previous);
      } else {
        this.settings.delete(quizId);
      }

      throw error;
    }

    return this.copySettings(updated);
  }

  deleteSettings(quizId: number): void {
    const previous = this.settings.get(quizId);

    if (!previous) {
      return;
    }

    this.settings.delete(quizId);

    try {
      this.saveChanges();
    } catch (error) {
      this.settings.set(quizId, previous);
      throw error;
    }
  }
}
