/**
 * server.js — 英語學習 App HTTP 伺服器
 *
 * 使用 Node.js 22+ 內建 node:http，零 npm 依賴。
 * 提供 REST API 端點與靜態檔案服務（public/ 目錄）。
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  createDatabase,
  getAllWords,
  getDueWords,
  getRandomWords,
  getQuizWords,
  updateWordReview,
} from "./db.js";

// ──────────────────────────────────────────────
// MIME type 對照表
// ──────────────────────────────────────────────

/** 副檔名 → Content-Type 的靜態對照，只服務已知類型 */
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
};

// ──────────────────────────────────────────────
// 輔助函式
// ──────────────────────────────────────────────

/**
 * 讀取 request body，回傳 Promise<string>。
 * @param {http.IncomingMessage} req
 * @returns {Promise<string>}
 */
async function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    req.on("error", reject);
  });
}

/**
 * 回傳 JSON response。
 * @param {http.ServerResponse} res
 * @param {number} status - HTTP 狀態碼
 * @param {unknown} data - 要序列化的資料
 */
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body, "utf-8"),
  });
  res.end(body);
}

/**
 * 回傳靜態檔案（from public/ 目錄）。
 * 使用 readFileSync — 靜態小檔案，同步讀取避免回調複雜度。
 * @param {http.ServerResponse} res
 * @param {string} filePath - 已驗證安全的絕對路徑
 * @param {string} mimeType - MIME type 字串
 */
function serveFile(res, filePath, mimeType) {
  try {
    const content = fs.readFileSync(filePath);
    res.writeHead(200, {
      "Content-Type": mimeType,
      "Content-Length": content.length,
    });
    res.end(content);
  } catch (err) {
    // 檔案不存在（ENOENT）或無讀取權限（EACCES）皆回傳 404
    sendJson(res, 404, { error: "找不到靜態資源" });
  }
}

// ──────────────────────────────────────────────
// Fisher-Yates 洗牌
// ──────────────────────────────────────────────

/**
 * Fisher-Yates 原地洗牌，回傳新陣列（不修改原陣列）。
 * @template T
 * @param {T[]} arr
 * @returns {T[]}
 */
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ──────────────────────────────────────────────
// createRequestHandler 工廠
// ──────────────────────────────────────────────

/**
 * 建立請求處理器工廠。
 * 接受已初始化的 db 實例，回傳 (req, res) => void 的 HTTP 請求處理器。
 * @param {import('node:sqlite').DatabaseSync} db
 * @returns {(req: http.IncomingMessage, res: http.ServerResponse) => void}
 */
export function createRequestHandler(db) {
  // 靜態根目錄，用於路徑遍歷安全檢查的基準
  const publicDir = path.resolve(import.meta.dirname, "public");
  // 加上路徑分隔符，讓 startsWith 不會誤判同前綴不同目錄的路徑
  const publicDirPrefix = publicDir + path.sep;

  return async function requestHandler(req, res) {
    const rawUrl = req.url ?? "/";
    const url = new URL(rawUrl, `http://${req.headers.host ?? "localhost"}`);
    const pathname = url.pathname;
    const method = req.method ?? "GET";

    try {
      // ── GET /api/words ─────────────────────────────────────────────────
      if (method === "GET" && pathname === "/api/words") {
        if (url.searchParams.get("due") === "true") {
          return sendJson(res, 200, getDueWords(db));
        }
        return sendJson(res, 200, getAllWords(db));
      }

      // ── GET /api/words/quiz ────────────────────────────────────────────
      // 取 10 題測驗題，每題含 4 個中文選項（1 正確 + 3 錯誤）
      if (method === "GET" && pathname === "/api/words/quiz") {
        const quizWords = getQuizWords(db, 10);
        const questions = quizWords.map((word) => {
          const others = getRandomWords(db, 3, [word.id]);
          const choices = shuffle([
            word.chinese,
            ...others.map((w) => w.chinese),
          ]);
          return {
            id: word.id,
            english: word.english,
            correct: word.chinese,
            choices,
          };
        });
        return sendJson(res, 200, questions);
      }

      // ── PATCH /api/words/:id/review ────────────────────────────────────
      // SM-2 更新，body 必須含 { known: boolean }
      const reviewMatch = pathname.match(/^\/api\/words\/(\d+)\/review$/);
      if (method === "PATCH" && reviewMatch !== null) {
        const id = parseInt(reviewMatch[1], 10);

        let body;
        try {
          body = JSON.parse(await readBody(req));
        } catch {
          return sendJson(res, 400, { error: "request body 必須是合法 JSON" });
        }

        if (typeof body.known !== "boolean") {
          return sendJson(res, 400, {
            error: "known 欄位為必填且必須是 boolean",
          });
        }

        updateWordReview(db, id, body.known);
        return sendJson(res, 200, { ok: true });
      }

      // ── GET / → public/index.html ──────────────────────────────────────
      if (method === "GET" && pathname === "/") {
        return serveFile(
          res,
          path.join(publicDir, "index.html"),
          MIME_TYPES[".html"],
        );
      }

      // ── GET /flashcard.html → public/flashcard.html ────────────────────
      if (method === "GET" && pathname === "/flashcard.html") {
        return serveFile(
          res,
          path.join(publicDir, "flashcard.html"),
          MIME_TYPES[".html"],
        );
      }

      // ── GET /css/* 和 /js/* 靜態資源 ──────────────────────────────────
      if (
        method === "GET" &&
        (pathname.startsWith("/css/") || pathname.startsWith("/js/"))
      ) {
        const ext = path.extname(pathname);
        const mimeType = MIME_TYPES[ext];
        if (mimeType === undefined) {
          // 非 .css / .js 的副檔名一律拒絕，防止洩漏非預期格式
          return sendJson(res, 404, { error: "不支援的靜態資源類型" });
        }

        // 安全性：解析後確認路徑在 public/ 目錄內，防路徑遍歷攻擊
        // 例如 /css/../../../etc/passwd 會被擋下
        const filePath = path.resolve(publicDir, pathname.slice(1));
        if (!filePath.startsWith(publicDirPrefix)) {
          return sendJson(res, 403, {
            error: "禁止存取 public/ 目錄以外的路徑",
          });
        }

        return serveFile(res, filePath, mimeType);
      }

      // ── 其他所有路由：404 JSON ─────────────────────────────────────────
      return sendJson(res, 404, { error: `找不到路徑 ${pathname}` });
    } catch (err) {
      // 非預期例外：記錄到 stderr，不把內部細節洩漏給用戶端
      console.error("[server] 非預期錯誤:", err);
      sendJson(res, 500, { error: "伺服器內部錯誤" });
    }
  };
}

// ──────────────────────────────────────────────
// 主程式（直接執行時啟動伺服器，被 import 時不執行）
// ──────────────────────────────────────────────

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = parseInt(process.env.PORT ?? "3010", 10);
  const db = createDatabase(path.join(import.meta.dirname, "words.db"));
  const server = http.createServer(createRequestHandler(db));
  server.listen(PORT, () =>
    console.log(`英語學習 App 啟動於 http://localhost:${PORT}`),
  );
}
