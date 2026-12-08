export class WeightedGradeCalculator {
    // Calculate how much one assessment contributes
    // to the student's overall course grade.
    static calculateContribution(
        scorePercentage: number,
        assessmentWeight: number
    ): number {
        if (
            !Number.isFinite(scorePercentage) ||
            scorePercentage < 0 ||
            scorePercentage > 100
        ) {
            throw new Error(
                "Score must be between 0 and 100."
            );
        }

        if (
            !Number.isFinite(assessmentWeight) ||
            assessmentWeight < 0 ||
            assessmentWeight > 100
        ) {
            throw new Error(
                "Assessment weight must be between 0 and 100."
            );
        }

        const contribution =
            (scorePercentage * assessmentWeight) / 100;

        return Math.round(contribution * 100) / 100;
    }

    // Sprint 3: Calculate the overall weighted course grade.
    static calculateOverallGrade(
        assessments: {
            scorePercentage: number;
            weight: number;
        }[]
    ): number {
        let totalGrade = 0;
        let totalWeight = 0;

        for (const assessment of assessments) {
            // Reuse the existing validation and calculation.
            totalGrade += this.calculateContribution(
                assessment.scorePercentage,
                assessment.weight
            );

            totalWeight += assessment.weight;
        }

        if (Math.round(totalWeight * 100) / 100 > 100) {
            throw new Error(
                "Total assessment weight cannot exceed 100%."
            );
        }

        return Math.round(totalGrade * 100) / 100;
    }
}
