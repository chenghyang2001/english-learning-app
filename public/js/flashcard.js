/**
 * flashcard.js — 英語閃卡 SRS 複習流程
 *
 * 以 <script type="module"> 載入（ESM，已在 flashcard.html 設定）。
 * flashcard.html 未載入 api.js，因此此模組自行封裝 fetch 邏輯，
 * 呼叫相同的 /api/words?due=true 和 /api/words/:id/review 端點。
 *
 * 流程：載入今日待複習 → 依序顯示卡片正面（英文）→ 點「翻面」顯示背面（中文）
 *       → 點「認識/不認識」更新 SRS → 下一張 → 全部完成顯示摘要。
 */

// ── DOM 參照 ──────────────────────────────────────────────────────────────

const progressEl = document.getElementById("progress");
const cardContainer = document.getElementById("card-container");
const cardInner = document.getElementById("card-inner");
const wordEnglish = document.getElementById("word-english");
const wordPos = document.getElementById("word-pos");
const wordChinese = document.getElementById("word-chinese");
const btnFlip = document.getElementById("btn-flip");
const reviewButtons = document.getElementById("review-buttons");
const btnKnown = document.getElementById("btn-known");
const btnUnknown = document.getElementById("btn-unknown");
const controls = document.getElementById("controls");
const summary = document.getElementById("summary");
const countKnown = document.getElementById("count-known");
const countUnknown = document.getElementById("count-unknown");

// ── 複習狀態 ─────────────────────────────────────────────────────────────

/** @type {object[]} 今日待複習的單字列表 */
let words = [];
let currentIdx = 0;
let knownCount = 0;
let unknownCount = 0;

// ── API 函式（模組私有，不掛 window）────────────────────────────────────

/**
 * 取今日待複習的單字。
 * @returns {Promise<{count:number,words:object[]}>}
 */
async function loadDueWords() {
  const res = await fetch("/api/words?due=true");
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error ?? "伺服器錯誤");
  }
  return res.json();
}

/**
 * PATCH /api/words/:id/review，更新 SM-2 SRS 記錄。
 * @param {number} id
 * @param {boolean} known
 * @returns {Promise<{ok:boolean}>}
 */
async function patchReview(id, known) {
  const res = await fetch(`/api/words/${id}/review`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ known }),
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new Error(d.error ?? "伺服器錯誤");
  }
  return res.json();
}

// ── 畫面邏輯 ─────────────────────────────────────────────────────────────

/**
 * 渲染第 idx 張卡片（正面：英文），重置翻面狀態。
 * @param {number} idx
 */
function renderCard(idx) {
  const word = words[idx];

  // 使用 textContent 防 XSS
  wordEnglish.textContent = word.english;
  wordPos.textContent = word.part_of_speech ?? "";
  wordChinese.textContent = word.chinese;

  // 重置翻面：移除 .flipped，隱藏認識/不認識按鈕，顯示翻面按鈕
  cardInner.classList.remove("flipped");
  reviewButtons.style.display = "none";
  btnFlip.style.display = "";

  progressEl.textContent = `第 ${idx + 1} / ${words.length} 張`;
}

/**
 * 顯示複習完成摘要，隱藏卡片與操作區。
 */
function showSummary() {
  cardContainer.style.display = "none";
  controls.style.display = "none";
  countKnown.textContent = knownCount;
  countUnknown.textContent = unknownCount;
  summary.classList.remove("hidden");
  progressEl.textContent = "複習完成！";
}

/**
 * 翻面：加上 .flipped class，切換顯示「認識/不認識」按鈕。
 */
function handleFlip() {
  cardInner.classList.add("flipped");
  btnFlip.style.display = "none";
  reviewButtons.style.display = "";
}

/**
 * 按下「認識」或「不認識」後，PATCH SRS 記錄並前進下一張。
 * 更新失敗時在 #progress 顯示錯誤（不跳卡，讓使用者可重試）。
 * @param {boolean} known
 */
async function handleReview(known) {
  // 暫時停用按鈕，防止重複點擊
  btnKnown.disabled = true;
  btnUnknown.disabled = true;

  const word = words[currentIdx];
  try {
    await patchReview(word.id, known);
  } catch (err) {
    progressEl.textContent = `記錄失敗：${err.message}`;
    btnKnown.disabled = false;
    btnUnknown.disabled = false;
    return;
  }

  if (known) {
    knownCount += 1;
  } else {
    unknownCount += 1;
  }

  btnKnown.disabled = false;
  btnUnknown.disabled = false;

  currentIdx += 1;
  if (currentIdx < words.length) {
    renderCard(currentIdx);
  } else {
    showSummary();
  }
}

// ── 初始化 ───────────────────────────────────────────────────────────────

/**
 * 頁面載入：fetch 今日待複習單字。
 * 空列表時顯示「今天的複習已完成！🎉」並隱藏卡片操作區。
 * fetch 失敗時在 #progress 顯示錯誤訊息。
 */
async function init() {
  try {
    const data = await loadDueWords();
    words = data.words ?? [];

    if (words.length === 0) {
      // 今日無待複習單字，直接顯示完成提示
      progressEl.textContent = "今天的複習已完成！🎉";
      cardContainer.style.display = "none";
      controls.style.display = "none";
      return;
    }

    renderCard(0);
  } catch (err) {
    progressEl.textContent = `載入失敗：${err.message}`;
    cardContainer.style.display = "none";
    controls.style.display = "none";
  }
}

// ── 事件綁定 ─────────────────────────────────────────────────────────────

btnFlip.addEventListener("click", handleFlip);
btnKnown.addEventListener("click", () => handleReview(true));
btnUnknown.addEventListener("click", () => handleReview(false));

init();
