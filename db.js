/**
 * db.js — 英語學習 App 資料庫層
 *
 * 使用 Node.js 22+ 內建 node:sqlite（DatabaseSync 同步 API），零 npm 依賴。
 * 所有 SQL 查詢均使用參數化查詢，防止 SQL Injection。
 */

import { DatabaseSync } from "node:sqlite";

// ──────────────────────────────────────────────
// Schema 定義
// ──────────────────────────────────────────────

const DDL_WORDS = `
  CREATE TABLE IF NOT EXISTS words (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    english         TEXT    NOT NULL,
    chinese         TEXT    NOT NULL,
    part_of_speech  TEXT    NOT NULL DEFAULT 'noun',
    cefr_level      TEXT    NOT NULL DEFAULT 'A1',
    srs_interval    INTEGER NOT NULL DEFAULT 1,
    next_review_at  TEXT    NOT NULL DEFAULT (date('now')),
    review_count    INTEGER NOT NULL DEFAULT 0
  )
`;

// 唯一索引：避免種子資料重複插入
const DDL_UNIQUE_IDX = `
  CREATE UNIQUE INDEX IF NOT EXISTS idx_words_english ON words(english)
`;

// ──────────────────────────────────────────────
// 種子資料（50 個英文單字）
// ──────────────────────────────────────────────

/** @type {Array<{english: string, chinese: string, part_of_speech: string, cefr_level: string}>} */
const SEED_WORDS = [
  // 名詞 20 個（cefr_level = A1，除 idea 為 A2）
  {
    english: "apple",
    chinese: "蘋果",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  { english: "book", chinese: "書", part_of_speech: "noun", cefr_level: "A1" },
  { english: "car", chinese: "汽車", part_of_speech: "noun", cefr_level: "A1" },
  { english: "door", chinese: "門", part_of_speech: "noun", cefr_level: "A1" },
  { english: "egg", chinese: "雞蛋", part_of_speech: "noun", cefr_level: "A1" },
  {
    english: "family",
    chinese: "家人",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "garden",
    chinese: "花園",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "house",
    chinese: "房子",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  { english: "job", chinese: "工作", part_of_speech: "noun", cefr_level: "A1" },
  { english: "key", chinese: "鑰匙", part_of_speech: "noun", cefr_level: "A1" },
  {
    english: "letter",
    chinese: "信件",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "money",
    chinese: "金錢",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "night",
    chinese: "夜晚",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "office",
    chinese: "辦公室",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "phone",
    chinese: "電話",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "question",
    chinese: "問題",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "road",
    chinese: "道路",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "school",
    chinese: "學校",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "time",
    chinese: "時間",
    part_of_speech: "noun",
    cefr_level: "A1",
  },
  {
    english: "idea",
    chinese: "想法",
    part_of_speech: "noun",
    cefr_level: "A2",
  }, // A2 例外

  // 動詞 20 個（cefr_level = A1）
  { english: "ask", chinese: "詢問", part_of_speech: "verb", cefr_level: "A1" },
  { english: "buy", chinese: "購買", part_of_speech: "verb", cefr_level: "A1" },
  { english: "come", chinese: "來", part_of_speech: "verb", cefr_level: "A1" },
  { english: "drink", chinese: "喝", part_of_speech: "verb", cefr_level: "A1" },
  { english: "eat", chinese: "吃", part_of_speech: "verb", cefr_level: "A1" },
  {
    english: "find",
    chinese: "找到",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "give",
    chinese: "給予",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "help",
    chinese: "幫助",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "know",
    chinese: "知道",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "learn",
    chinese: "學習",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "make",
    chinese: "製作",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "need",
    chinese: "需要",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "open",
    chinese: "打開",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "play",
    chinese: "玩耍",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "read",
    chinese: "閱讀",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  { english: "say", chinese: "說", part_of_speech: "verb", cefr_level: "A1" },
  {
    english: "take",
    chinese: "拿取",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  { english: "use", chinese: "使用", part_of_speech: "verb", cefr_level: "A1" },
  {
    english: "want",
    chinese: "想要",
    part_of_speech: "verb",
    cefr_level: "A1",
  },
  {
    english: "write",
    chinese: "寫作",
    part_of_speech: "verb",
    cefr_level: "A1",
  },

  // 形容詞 10 個（cefr_level = A1）
  {
    english: "big",
    chinese: "大的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "cold",
    chinese: "冷的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "easy",
    chinese: "容易的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "fast",
    chinese: "快速的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "good",
    chinese: "好的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "happy",
    chinese: "快樂的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "long",
    chinese: "長的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "new",
    chinese: "新的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "old",
    chinese: "舊的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
  {
    english: "small",
    chinese: "小的",
    part_of_speech: "adjective",
    cefr_level: "A1",
  },
];

const SQL_INSERT_SEED = `
  INSERT OR IGNORE INTO words (english, chinese, part_of_speech, cefr_level)
  VALUES (?, ?, ?, ?)
`;

// ──────────────────────────────────────────────
// 公開函式
// ──────────────────────────────────────────────

/**
 * 建立資料庫連線、建表、插入種子資料。
 * @param {string} dbPath - 資料庫檔案路徑，傳 ':memory:' 可用於測試。
 * @returns {DatabaseSync} 已初始化的資料庫實例。
 */
export function createDatabase(dbPath) {
  const db = new DatabaseSync(dbPath);

  // 建表與唯一索引
  db.exec(DDL_WORDS);
  db.exec(DDL_UNIQUE_IDX);

  // 批次插入種子資料（OR IGNORE 避免重複）
  const stmt = db.prepare(SQL_INSERT_SEED);
  for (const word of SEED_WORDS) {
    stmt.run(word.english, word.chinese, word.part_of_speech, word.cefr_level);
  }

  // 確認 50 筆種子都在（偵測 IGNORE 漏失的情況）
  const { count } = db.prepare("SELECT COUNT(*) AS count FROM words").get();
  if (count < SEED_WORDS.length) {
    // 僅警告，不阻斷（可能是資料庫已存在更多資料）
    console.warn(
      `[db] 警告：種子資料筆數為 ${count}，預期至少 ${SEED_WORDS.length} 筆`,
    );
  }

  return db;
}

/**
 * 取所有單字（含 SRS 欄位），依 english ASC 排序。
 * @param {DatabaseSync} db
 * @returns {object[]}
 */
export function getAllWords(db) {
  return db.prepare("SELECT * FROM words ORDER BY english ASC").all();
}

/**
 * 取今日到期的複習單字（next_review_at <= 今日）。
 * @param {DatabaseSync} db
 * @returns {{ count: number, words: object[] }}
 */
export function getDueWords(db) {
  const words = db
    .prepare(
      `SELECT * FROM words
       WHERE date(next_review_at) <= date('now')
       ORDER BY next_review_at ASC`,
    )
    .all();
  return { count: words.length, words };
}

/**
 * 取 N 個不在 excludeIds 中的隨機單字（用於測驗選項）。
 * excludeIds 為空陣列時不加 NOT IN 條件。
 * @param {DatabaseSync} db
 * @param {number} count
 * @param {number[]} excludeIds
 * @returns {object[]}
 */
export function getRandomWords(db, count, excludeIds) {
  if (excludeIds.length === 0) {
    // 沒有排除 ID 時直接隨機抽取，避免空 NOT IN 造成 SQLite 語法問題
    return db
      .prepare("SELECT * FROM words ORDER BY RANDOM() LIMIT ?")
      .all(count);
  }

  // 動態產生 NOT IN 的佔位符（個數對應 excludeIds 長度）
  const placeholders = excludeIds.map(() => "?").join(", ");
  return db
    .prepare(
      `SELECT * FROM words
       WHERE id NOT IN (${placeholders})
       ORDER BY RANDOM()
       LIMIT ?`,
    )
    .all(...excludeIds, count);
}

/**
 * 取 N 個隨機單字組成測驗題（不重複）。
 * @param {DatabaseSync} db
 * @param {number} count
 * @returns {object[]}
 */
export function getQuizWords(db, count) {
  return db.prepare("SELECT * FROM words ORDER BY RANDOM() LIMIT ?").all(count);
}

/**
 * SM-2 複習更新。
 * - known=true  → srs_interval * 2（上限 30 天）
 * - known=false → srs_interval = 1
 * next_review_at 設為 date('now', '+N days')，review_count + 1。
 * @param {DatabaseSync} db
 * @param {number} id - 單字 id
 * @param {boolean} known - 是否答對
 */
export function updateWordReview(db, id, known) {
  if (known) {
    // 答對：間隔加倍（上限 30 天）
    db.prepare(
      `UPDATE words
       SET srs_interval    = MIN(srs_interval * 2, 30),
           next_review_at  = date('now', '+' || MIN(srs_interval * 2, 30) || ' days'),
           review_count    = review_count + 1
       WHERE id = ?`,
    ).run(id);
  } else {
    // 答錯：間隔重置為 1 天
    db.prepare(
      `UPDATE words
       SET srs_interval    = 1,
           next_review_at  = date('now', '+1 days'),
           review_count    = review_count + 1
       WHERE id = ?`,
    ).run(id);
  }
}
