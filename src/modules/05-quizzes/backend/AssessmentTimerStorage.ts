import { MODULE_DATA_DIR } from "./dataPath";
import * as fs from "fs";
import * as path from "path";

export interface AssessmentDeadlineRecord {
  quizId: number;
  attemptId: number;
  studentId: string;
  startedAt: string;
  deadline: string;
}

export class AssessmentTimerStorage {
  constructor(
    private filePath: string | null = path.join(
      MODULE_DATA_DIR,
      "assessment-timers.json"
    )
  ) {}

  load(): AssessmentDeadlineRecord[] {
    if (this.filePath === null || !fs.existsSync(this.filePath)) {
      return [];
    }

    const records = JSON.parse(
      fs.readFileSync(this.filePath, "utf8")
    );

    if (!Array.isArray(records)) {
      throw new Error("Invalid assessment timer storage.");
    }

    return records;
  }

  save(records: AssessmentDeadlineRecord[]): void {
    if (this.filePath === null) return;
    fs.mkdirSync(path.dirname(this.filePath), {
      recursive: true,
    });

    const temporaryFile = this.filePath + ".tmp";

    fs.writeFileSync(
      temporaryFile,
      JSON.stringify(records, null, 2),
      "utf8"
    );

    fs.renameSync(temporaryFile, this.filePath);
  }
}

