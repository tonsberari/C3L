
export interface Course {
    id: string;
    code: string;
    title: string;
    description: string;
    capacity: number;
    enrollments: string[];
    instructorId: string | null;
    archived: boolean;
}

interface CourseListResponse {
    courses: Course[];
}

export class CourseManagementClient {
    constructor(private readonly baseUrl: string) {}

    async getCourses(): Promise<Course[]> {
        if (!this.baseUrl.trim()) {
            throw new Error(
                "Course Management API URL is not configured."
            );
        }

        const url =
            `${this.baseUrl.replace(/\/$/, "")}/02-courses/api/courses`;

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Course Management API returned ${response.status}.`
            );
        }

        const data = (await response.json()) as CourseListResponse;

        if (!data || !Array.isArray(data.courses)) {
            throw new Error(
                "Invalid response from Course Management API."
            );
        }

        return data.courses;
    }

    async getCourseById(courseId: string): Promise<Course | undefined> {
        const courses = await this.getCourses();

        return courses.find(course => course.id === courseId);
    }
}
