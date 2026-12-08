
export type AssessmentType = "Quiz" | "Midterm" | "Final Exam";

export class Quiz {
    private quizID: number;
    private title: string;
    private description: string;
    private assessmentType: AssessmentType;
    private courseId: string | null;
    private weight: number;

    constructor(
        id: number,
        quizTitle: string,
        quizDescription: string,
        assessmentType: AssessmentType = "Quiz",
        courseId: string | null = null,
        weight: number = 0
    ) {
        if (quizTitle.trim() === "") {
            throw new Error("Quiz title cannot be empty.");
        }

        if (
            assessmentType !== "Quiz" &&
            assessmentType !== "Midterm" &&
            assessmentType !== "Final Exam"
        ) {
            throw new Error("Invalid assessment type.");
        }

        if (
            courseId !== null &&
            (typeof courseId !== "string" ||
                courseId.trim() === "")
        ) {
            throw new Error("Invalid course ID.");
        }

        this.validateWeight(weight);

        this.quizID = id;
        this.title = quizTitle.trim();
        this.description = quizDescription.trim();
        this.assessmentType = assessmentType;
        this.courseId =
            courseId === null ? null : courseId.trim();
        this.weight = weight;
    }

    getQuizID(): number {
        return this.quizID;
    }

    getTitle(): string {
        return this.title;
    }

    getDescription(): string {
        return this.description;
    }

    getAssessmentType(): AssessmentType {
        return this.assessmentType;
    }

    // Sprint 3: Get the course associated with this assessment.
    getCourseId(): string | null {
        return this.courseId;
    }

    // Sprint 3: Get the assessment weight as a percentage.
    getWeight(): number {
        return this.weight;
    }

    // Sprint 2: Edit an existing quiz.
    updateQuiz(
        newTitle: string,
        newDescription: string
    ): void {
        if (newTitle.trim() === "") {
            throw new Error("Quiz title cannot be empty.");
        }

        this.title = newTitle.trim();
        this.description = newDescription.trim();
    }

    // Sprint 3: Change the assessment type.
    setAssessmentType(newType: AssessmentType): void {
        if (
            newType !== "Quiz" &&
            newType !== "Midterm" &&
            newType !== "Final Exam"
        ) {
            throw new Error("Invalid assessment type.");
        }

        this.assessmentType = newType;
    }

    // Sprint 3: Associate an assessment with a course.
    setCourseId(newCourseId: string | null): void {
        if (
            newCourseId !== null &&
            (typeof newCourseId !== "string" ||
                newCourseId.trim() === "")
        ) {
            throw new Error("Invalid course ID.");
        }

        this.courseId =
            newCourseId === null ? null : newCourseId.trim();
    }

    // Sprint 3: Update the percentage weight.
    setWeight(newWeight: number): void {
        this.validateWeight(newWeight);
        this.weight = newWeight;
    }

    // Reject invalid weights.
    private validateWeight(weight: number): void {
        if (
            typeof weight !== "number" ||
            !Number.isFinite(weight) ||
            weight < 0 ||
            weight > 100
        ) {
            throw new Error(
                "Assessment weight must be between 0 and 100."
            );
        }
    }

    displayQuiz(): void {
        console.log(`Quiz ID: ${this.quizID}`);
        console.log(`Title: ${this.title}`);
        console.log(`Description: ${this.description}`);
        console.log(`Assessment Type: ${this.assessmentType}`);
        console.log(
            `Course ID: ${this.courseId ?? "Not assigned"}`
        );
        console.log(`Weight: ${this.weight}%`);
    }
}
