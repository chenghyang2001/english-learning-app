/**
 * api.js — fetch 工具函式，供 quiz.js 和 flashcard.js 共用
 *
 * 函式掛在 window 上，由 <script src="/js/api.js"> 載入（非 ESM）。
 * 非 OK response 時從 JSON body 取 error 訊息拋出，讓呼叫者 try/catch 處理。
 *
 * API 資料格式（對應 server.js）：
 *   GET  /api/words         → object[]（全部單字陣列）
 *   GET  /api/words?due=true → { count: number, words: object[] }
 *   GET  /api/words/quiz    → Array<{id, english, correct, choices}>
 *   PATCH /api/words/:id/review body:{known:boolean} → { ok: true }
 */

/**
 * 取得所有單字，可選 due=true 只取今日待複習。
 * @param {boolean} [due=false]
 * @returns {Promise<object[]|{count:number,words:object[]}>}
 */
window.fetchWords = async function fetchWords(due = false) {
  const url = due ? "/api/words?due=true" : "/api/words";
  const res = await fetch(url);
  if (!res.ok) {
    return res.json().then((d) => {
      throw new Error(d.error ?? "伺服器錯誤");
    });
  }
  return res.json();
};

/**
 * 取得 10 題測驗題，每題含 4 個中文選項（1 正確 + 3 隨機）。
 * @returns {Promise<Array<{id:number,english:string,correct:string,choices:string[]}>>}
 */
window.fetchQuiz = async function fetchQuiz() {
  const res = await fetch("/api/words/quiz");
  if (!res.ok) {
    return res.json().then((d) => {
      throw new Error(d.error ?? "伺服器錯誤");
    });
  }
  return res.json();
};

/**
 * 更新單字 SRS 記錄（SM-2 演算法：答對間隔加倍，答錯重置為 1 天）。
 * @param {number} id    - 單字 id
 * @param {boolean} known - 是否認識
 * @returns {Promise<{ok:boolean}>}
 */
window.reviewWord = async function reviewWord(id, known) {
  const res = await fetch(`/api/words/${id}/review`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ known }),
  });
  if (!res.ok) {
    return res.json().then((d) => {
      throw new Error(d.error ?? "伺服器錯誤");
    });
  }
  return res.json();
};
