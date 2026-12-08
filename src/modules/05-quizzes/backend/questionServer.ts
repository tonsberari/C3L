import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { MultipleChoiceQuestionManager } from "./MultipleChoiceQuestionManager";
import { MultipleChoiceQuestion } from "./MultipleChoiceQuestion";
import { Quiz } from "./Quiz";

const toJson = (q: MultipleChoiceQuestion) => ({
  id: q.id,
  text: q.text,
  options: q.options,
  correctIndex: q.correctIndex,
});

function readBody(req: http.IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("Invalid JSON."));
      }
    });
  });
}

function send(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

/** Builds a server with its own fresh manager and quiz (so tests don't share state). */
export function createApp(): http.Server {
  const manager = new MultipleChoiceQuestionManager();
  const quiz = new Quiz(1, "Sprint 2 Quiz", "Demo quiz for question management");

  // Seed data so the page isn't empty during the demo
  const seed = manager.create("Which language are we using?", ["Python", "TypeScript", "Java"], 1);
  manager.addToQuiz(quiz, seed.id);

  function state() {
    const inQuiz = manager.getQuestionsForQuiz(quiz);
    const ids = new Set(inQuiz.map((q) => q.id));
    return {
      quiz: { id: quiz.getQuizID(), title: quiz.getTitle() },
      inQuiz: inQuiz.map(toJson),
      library: manager.getAll().filter((q) => !ids.has(q.id)).map(toJson),
    };
  }

  return http.createServer(async (req, res) => {
    const url = req.url ?? "/";
    const method = req.method ?? "GET";

    if (method === "GET" && (url === "/" || url === "/index.html")) {
      const file = path.join(__dirname, "..", "public", "index.html");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.readFileSync(file));
      return;
    }

    try {
      if (method === "GET" && url === "/api/state") {
        return send(res, 200, state());
      }

      if (method === "POST" && url === "/api/questions") {
        const b = await readBody(req);
        const q = manager.create(String(b.text ?? ""), (b.options ?? []).map(String), Number(b.correctIndex));
        if (b.addToQuiz !== false) manager.addToQuiz(quiz, q.id);
        return send(res, 201, state());
      }

      const qMatch = url.match(/^\/api\/questions\/(\d+)$/);
      if (qMatch) {
        const id = Number(qMatch[1]);
        if (method === "PUT") {
          const b = await readBody(req);
          manager.update(id, String(b.text ?? ""), (b.options ?? []).map(String), Number(b.correctIndex));
          return send(res, 200, state());
        }
        if (method === "DELETE") {
          manager.delete(id);
          return send(res, 200, state());
        }
      }

      if (method === "POST" && url === "/api/quiz/questions") {
        const b = await readBody(req);
        manager.addToQuiz(quiz, Number(b.questionId));
        return send(res, 200, state());
      }

      const rm = url.match(/^\/api\/quiz\/questions\/(\d+)$/);
      if (rm && method === "DELETE") {
        manager.removeFromQuiz(quiz, Number(rm[1]));
        return send(res, 200, state());
      }

      const mv = url.match(/^\/api\/quiz\/questions\/(\d+)\/move$/);
      if (mv && method === "POST") {
        const b = await readBody(req);
        manager.moveInQuiz(quiz, Number(mv[1]), Number(b.position));
        return send(res, 200, state());
      }

      send(res, 404, { error: "Not found." });
    } catch (err) {
      send(res, 400, { error: err instanceof Error ? err.message : "Unexpected error." });
    }
  });
}

// Only start listening when run directly (npm run ui), not when imported by tests.
if (require.main === module) {
  const PORT = 3000;
  createApp().listen(PORT, () => console.log(`Question manager running at http://localhost:${PORT}`));
}