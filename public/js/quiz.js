/**
 * quiz.js — 英語詞彙測驗邏輯（SPA，繁中介面）
 *
 * 以 <script src="/js/quiz.js"> 載入（非 ESM），依賴 api.js 掛在 window 上的
 * fetchWords 與 fetchQuiz 函式。
 *
 * 流程：載入單字數 → 點「開始測驗」→ 顯示 10 題 → 點選後標示對錯 0.8s 自動下一題
 *       → 顯示結果（分數 / 評語 / 錯誤清單）→ 「再測一次」重新 fetch 測驗題。
 *
 * 安全性：所有動態文字使用 textContent，禁用 innerHTML（防 XSS）。
 */

(function () {
  "use strict";

  // ── DOM 參照 ──────────────────────────────────────────────────────────────

  const viewStart = document.getElementById("view-start");
  const viewQuiz = document.getElementById("view-quiz");
  const viewResults = document.getElementById("view-results");

  // 開始畫面
  const wordCountInfo = document.getElementById("word-count-info");
  const btnStart = document.getElementById("btn-start");
  const startError = document.getElementById("start-error");

  // 測驗畫面
  const progressBar = document.getElementById("progress-bar");
  // HTML 未設 id="progress-bar-wrap"，以 class 選取（用於更新 aria-valuenow）
  const progressBarWrap = document.querySelector(".progress-bar-wrap");
  const questionNum = document.getElementById("question-num");
  const englishWord = document.getElementById("english-word");
  const optionBtns = [
    document.getElementById("option-a"),
    document.getElementById("option-b"),
    document.getElementById("option-c"),
    document.getElementById("option-d"),
  ];
  const quizError = document.getElementById("quiz-error");

  // 結果畫面
  const scoreDisplay = document.getElementById("score-display");
  const scoreLabel = document.getElementById("score-label");
  const perfectMsg = document.getElementById("perfect-msg");
  const missedList = document.getElementById("missed-list");
  const btnAgain = document.getElementById("btn-again");
  const resultsError = document.getElementById("results-error");

  // ── 測驗狀態 ─────────────────────────────────────────────────────────────

  /** @type {Array<{id:number,english:string,correct:string,choices:string[]}>} */
  let questions = [];
  let currentIndex = 0;
  let score = 0;
  /** @type {Array<{english:string,correct:string}>} */
  let missedWords = [];
  /** 答題動畫期間鎖定，防止重複點擊 */
  let isAnswering = false;

  // ── 工具函式 ─────────────────────────────────────────────────────────────

  /**
   * 切換可見 view（只顯示目標 view，其他加上 active class 的全部移除）。
   * CSS 負責 .view.active 的顯示/隱藏邏輯。
   * @param {HTMLElement} target
   */
  function showView(target) {
    [viewStart, viewQuiz, viewResults].forEach((v) => {
      v.classList.toggle("active", v === target);
    });
  }

  /**
   * 顯示錯誤訊息（使用 textContent 防 XSS）。
   * @param {HTMLElement} el
   * @param {string} msg
   */
  function showError(el, msg) {
    el.textContent = msg;
    el.hidden = false;
  }

  /** @param {HTMLElement} el */
  function hideError(el) {
    el.textContent = "";
    el.hidden = true;
  }

  /**
   * 依分數回傳繁中評語。
   * 閾值：< 60 → 加油；≥ 7 → 還不錯；≥ 8 → 很好；≥ 9 → 優秀；10 → 滿分。
   * @param {number} s
   * @returns {string}
   */
  function getScoreLabel(s) {
    if (s === 10) return "滿分！";
    if (s >= 9) return "優秀！";
    if (s >= 8) return "很好！";
    if (s >= 7) return "還不錯！";
    return "繼續加油！";
  }

  // ── 測驗核心邏輯 ─────────────────────────────────────────────────────────

  /**
   * 渲染第 index 道題目：更新進度條、英文單字、四個選項按鈕。
   * @param {number} index
   */
  function renderQuestion(index) {
    const q = questions[index];
    const displayNum = index + 1;
    const total = questions.length;

    // 更新進度條寬度與 ARIA 屬性
    const pct = (displayNum / total) * 100;
    progressBar.style.width = pct + "%";
    if (progressBarWrap !== null) {
      progressBarWrap.setAttribute("aria-valuenow", displayNum);
    }
    questionNum.textContent = `第 ${displayNum} / ${total} 題`;

    // 顯示英文單字
    englishWord.textContent = q.english;

    // 重置四個選項按鈕（清除上一題的對錯樣式）
    optionBtns.forEach((btn, i) => {
      btn.textContent = q.choices[i];
      btn.className = "option-btn";
      btn.disabled = false;
    });

    hideError(quizError);
  }

  /**
   * 處理使用者點選選項：標示對/錯、0.8s 後自動進下一題。
   * @param {HTMLButtonElement} clickedBtn
   */
  function handleOptionClick(clickedBtn) {
    if (isAnswering) return;
    isAnswering = true;

    const q = questions[currentIndex];
    const isCorrect = clickedBtn.textContent === q.correct;

    if (isCorrect) {
      clickedBtn.classList.add("correct");
      score += 1;
    } else {
      clickedBtn.classList.add("wrong");
      // 同步標示正確答案讓使用者看到
      optionBtns.forEach((b) => {
        if (b.textContent === q.correct) {
          b.classList.add("correct");
        }
      });
      missedWords.push({ english: q.english, correct: q.correct });
    }

    // 停用所有選項，防止動畫期間重複點擊
    optionBtns.forEach((b) => {
      b.disabled = true;
    });

    setTimeout(() => {
      currentIndex += 1;
      isAnswering = false;
      if (currentIndex < questions.length) {
        renderQuestion(currentIndex);
      } else {
        showResults();
      }
    }, 800);
  }

  /**
   * 10 題作答完畢後顯示結果畫面。
   * 用 createElement + textContent 建 missedList，確保不含 HTML 注入。
   */
  function showResults() {
    const total = questions.length;
    scoreDisplay.textContent = `${score} / ${total}`;
    scoreLabel.textContent = getScoreLabel(score);

    // 滿分訊息
    perfectMsg.hidden = score !== total;

    // 錯誤清單
    if (missedWords.length > 0) {
      missedList.textContent = "";
      missedWords.forEach(({ english, correct }) => {
        const li = document.createElement("li");

        const enSpan = document.createElement("span");
        enSpan.className = "en-word";
        enSpan.textContent = english;

        const zhSpan = document.createElement("span");
        zhSpan.className = "zh-meaning";
        zhSpan.textContent = correct;

        li.appendChild(enSpan);
        li.appendChild(document.createTextNode(" "));
        li.appendChild(zhSpan);
        missedList.appendChild(li);
      });
      missedList.hidden = false;
    } else {
      missedList.textContent = "";
      missedList.hidden = true;
    }

    hideError(resultsError);
    showView(viewResults);
  }

  /**
   * 共用的「開始/重啟測驗」流程：fetch 題目、重置狀態、切換到測驗 view。
   * 失敗時在 errorEl 元素顯示錯誤（呼叫者傳入對應 view 的 error 元素）。
   * @param {HTMLElement} errorEl - 顯示錯誤的目標元素
   */
  async function startQuizFlow(errorEl) {
    try {
      const data = await window.fetchQuiz();
      questions = Array.isArray(data) ? data : [];
      currentIndex = 0;
      score = 0;
      missedWords = [];
      isAnswering = false;

      showView(viewQuiz);
      renderQuestion(0);
    } catch (err) {
      showError(errorEl, `載入測驗失敗：${err.message}`);
    }
  }

  // ── 初始化 ───────────────────────────────────────────────────────────────

  /**
   * 頁面載入：fetch 全部單字數量，顯示於 #word-count-info，解鎖開始按鈕。
   * 失敗時顯示 #start-error，按鈕維持 disabled。
   */
  async function init() {
    try {
      const data = await window.fetchWords(false);
      // getAllWords 回傳純陣列；due=true 的 getDueWords 才回傳 {count,words}
      const count = Array.isArray(data) ? data.length : (data.count ?? 0);
      wordCountInfo.textContent = `資料庫共有 ${count} 個單字`;
      btnStart.disabled = false;
      btnStart.setAttribute("aria-disabled", "false");
      hideError(startError);
    } catch (err) {
      showError(startError, `載入失敗：${err.message}`);
      wordCountInfo.textContent = "";
    }
  }

  // ── 事件綁定 ─────────────────────────────────────────────────────────────

  btnStart.addEventListener("click", () => {
    hideError(startError);
    startQuizFlow(startError);
  });

  optionBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      handleOptionClick(btn);
    });
  });

  btnAgain.addEventListener("click", () => {
    hideError(resultsError);
    startQuizFlow(resultsError);
  });

  // 啟動：頁面就緒後立即取單字數
  init();
})();
