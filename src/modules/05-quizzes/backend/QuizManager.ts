import { Quiz, AssessmentType } from "./Quiz";
import { QuizStorage, QuizRecord } from "./QuizStorage";

export class QuizManager {
    private quizzes: Quiz[] = [];
    private nextQuizID: number = 1;
    private storage: QuizStorage | undefined;

    constructor(storage?: QuizStorage) {
        this.storage = storage;

        if (this.storage) {
            const savedQuizzes = this.storage.loadQuizzes();

            this.quizzes = savedQuizzes.map(
                record => new Quiz(
                    record.id,
                    record.title,
                    record.description,
                    record.assessmentType ?? "Quiz",
                    record.courseId ?? null,
                    record.weight ?? 0
                )
            );

            if (savedQuizzes.length > 0) {
                this.nextQuizID =
                    Math.max(...savedQuizzes.map(q => q.id)) + 1;
            }
        }
    }

    private saveChanges(): void {
        if (!this.storage) {
            return;
        }

        const records: QuizRecord[] = this.quizzes.map(
            quiz => ({
                id: quiz.getQuizID(),
                title: quiz.getTitle(),
                description: quiz.getDescription(),
                assessmentType: quiz.getAssessmentType(),
                courseId: quiz.getCourseId(),
                weight: quiz.getWeight()
            })
        );

        this.storage.saveQuizzes(records);
    }

    // Create a Quiz, Midterm, or Final Exam.
    // Course IDs come from Course Management (Module 2).
    createQuiz(
        title: string,
        description: string,
        assessmentType: AssessmentType = "Quiz",
        courseId: string | null = null,
        weight: number = 0
    ): Quiz {
        const quiz = new Quiz(
            this.nextQuizID,
            title,
            description,
            assessmentType,
            courseId,
            weight
        );

        // Prevent assessments in the same course from exceeding 100%.
    if (courseId !== null) {
        const currentTotal = this.getTotalWeightByCourse(courseId);

        if (Math.round((currentTotal + weight) * 100) / 100 > 100) {
            throw new Error(
                "Total assessment weight cannot exceed 100%."
            );
        }
    }

        this.quizzes.push(quiz);
        this.nextQuizID++;

        this.saveChanges();

        return quiz;
    }

    getAllQuizzes(): Quiz[] {
        return [...this.quizzes];
    }

    // Sprint 3: Retrieve assessments for one course.
    getQuizzesByCourse(courseId: string): Quiz[] {
        if (typeof courseId !== "string" || courseId.trim() === "") {
            throw new Error("Invalid course ID.");
        }

        return this.quizzes.filter(
            quiz => quiz.getCourseId() === courseId.trim()
        );
    }

    // Sprint 3: Calculate total assessment weight for one course.
    getTotalWeightByCourse(courseId: string): number {
        const assessments = this.getQuizzesByCourse(courseId);

        const total = assessments.reduce(
            (sum, assessment) => sum + assessment.getWeight(),
            0
        );

        // Avoid small floating-point rounding errors.
        return Math.round(total * 100) / 100;
    }

    getQuizByID(id: number): Quiz | undefined {
        return this.quizzes.find(
            quiz => quiz.getQuizID() === id
        );
    }

    updateQuiz(
        id: number,
        title: string,
        description: string
    ): void {
        const quiz = this.getQuizByID(id);

        if (!quiz) {
            throw new Error("Quiz not found.");
        }

        quiz.updateQuiz(title, description);
        this.saveChanges();
    }

    // Sprint 3: Change an assessment's type.
    updateAssessmentType(
        id: number,
        assessmentType: AssessmentType
    ): void {
        const quiz = this.getQuizByID(id);

        if (!quiz) {
            throw new Error("Quiz not found.");
        }

        quiz.setAssessmentType(assessmentType);
        this.saveChanges();
    }

    // Sprint 3: Associate an assessment with a course.
    updateCourseId(
        id: number,
        courseId: string | null
    ): void {
        const quiz = this.getQuizByID(id);

        if (!quiz) {
            throw new Error("Quiz not found.");
        }

        quiz.setCourseId(courseId);
        this.saveChanges();
    }

    // Sprint 3: Update and save an assessment's weight.

    // Sprint 3: Update an assessment's weight safely.
    updateWeight(id: number, weight: number): void {
        const quiz = this.getQuizByID(id);

        if (!quiz) {
            throw new Error("Quiz not found.");
        }

        // Validate the new weight before changing anything.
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

        const courseId = quiz.getCourseId();

        if (courseId !== null) {
            const currentTotal =
                this.getTotalWeightByCourse(courseId);

            // Remove this assessment's old weight before
            // checking whether its new weight will fit.
            const newTotal =
                currentTotal - quiz.getWeight() + weight;

            if (Math.round(newTotal * 100) / 100 > 100) {
                throw new Error(
                    "Total assessment weight cannot exceed 100%."
                );
            }
        }

        quiz.setWeight(weight);
        this.saveChanges();
    }


    deleteQuiz(id: number): void {
        const index = this.quizzes.findIndex(
            quiz => quiz.getQuizID() === id
        );

        if (index === -1) {
            throw new Error("Quiz not found.");
        }

        this.quizzes.splice(index, 1);
        this.saveChanges();
    }
}
