export class MultipleChoiceQuestion {
  constructor(
    public readonly id: number,
    public readonly text: string,
    public readonly options: string[],
    public readonly correctIndex: number,
    public readonly marks: number = 1
  ) {
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error("Question ID must be a positive integer.");
    }

    if (text.trim() === "") {
      throw new Error("Question text cannot be empty.");
    }

    if (options.length < 2) {
      throw new Error(
        "A multiple-choice question needs at least two options."
      );
    }

    if (options.some((o) => o.trim() === "")) {
      throw new Error("Answer options cannot be empty.");
    }

    if (
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= options.length
    ) {
      throw new Error("Correct answer index is out of range.");
    }

    if (!Number.isFinite(marks) || marks <= 0) {
      throw new Error("Question marks must be greater than zero.");
    }
  }

  checkAnswer(selectedIndex: number): boolean {
    if (
      !Number.isInteger(selectedIndex) ||
      selectedIndex < 0 ||
      selectedIndex >= this.options.length
    ) {
      throw new Error("Selected answer is invalid.");
    }

    return selectedIndex === this.correctIndex;
  }
}