(function () {
  "use strict";

  const dataset = window.BERUF_VOCAB;
  if (!dataset || !Array.isArray(dataset.words) || dataset.words.length === 0) {
    document.body.innerHTML = '<main style="max-width:680px;margin:80px auto;padding:24px;font-family:system-ui"><h1>Die Wortschatzdaten konnten nicht geladen werden.</h1><p>Bitte prüfe, ob <code>data/vocabulary.js</code> neben der App liegt.</p></main>';
    return;
  }

  const fokus = window.FOKUS_VOCAB;
  if (fokus) {
    for (const word of dataset.words) {
      const placements = fokus.occurrences[word.id];
      if (placements?.length) word.occurrences.push(...placements);
    }
    dataset.words.push(...fokus.words);
    dataset.meta.books.push(fokus.book);
    dataset.meta.total = dataset.words.length;
    Object.assign(dataset.meta.duplicateAliases, fokus.duplicateAliases);
  }

  const STORAGE_KEY = "beruf-b2-flashcards-v1";
  const NAVIGATION_TIP_KEY = "beruf-navigation-tip-v1";
  const THEME_MODE_VERSION = 2;
  const START_SCOPE_VERSION = 1;
  const VALID_STATUSES = new Set(["learning", "mastered"]);
  const TEST_MODES = new Set(["mixed", "write", "choice", "listening", "grammar", "verbforms", "sentence"]);
  const STORED_TEST_MODES = new Set([...TEST_MODES, "reverse"]);
  const TEST_CARD_SELECTIONS = new Set(["mastered", "learning", "both", "verified", "due", "all"]);
  const TEST_HISTORY_LIMIT = 30;
  const MASTERY_INTERVAL_DAYS = [1, 3, 7, 14, 30];
  const ASSESSMENT_EVIDENCE_LABELS = {
    meaning: "Bedeutung",
    german: "deutsches Wort",
    listening: "Hören & Schreiben",
    sentenceChoice: "Satz-Auswahl",
    sentenceWrite: "Satz schreiben",
    article: "Artikel / Genus",
    plural: "Plural",
    preposition: "Präposition",
    case: "Kasus",
    auxiliary: "Hilfsverb",
    preterite: "Präteritum",
    perfect: "Perfekt",
  };
  const ASSESSMENT_EVIDENCE_KEYS = new Set(Object.keys(ASSESSMENT_EVIDENCE_LABELS));
  const CLOZE_STOP_WORDS = new Set([
    "aber", "als", "am", "an", "auf", "aus", "bei", "das", "dem", "den", "der", "des", "die", "ein", "eine", "einem", "einen", "einer", "eines", "er", "es", "für", "hat", "haben", "im", "in", "ist", "man", "mit", "oder", "sein", "sich", "sie", "und", "vom", "von", "war", "werden", "wird", "zu", "zum", "zur",
  ]);
  const TEST_MODE_LABELS = {
    mixed: "Adaptive Gesamtprüfung",
    write: "Deutsch auswählen",
    choice: "Bedeutung auswählen",
    listening: "Hörtest",
    grammar: "Grammatik",
    verbforms: "Präteritum & Perfekt",
    sentence: "Beispielsatz ergänzen",
    reverse: "Bedeutung schreiben (früher)",
  };
  const PRONUNCIATION_VOICE = "de-DE-ConradNeural";
  const PRONUNCIATION_BASE_PATH = `./assets/audio/${PRONUNCIATION_VOICE}`;
  const duplicateAliases = dataset.meta.duplicateAliases && typeof dataset.meta.duplicateAliases === "object" ? dataset.meta.duplicateAliases : {};
  const wordIds = new Set(dataset.words.map((word) => word.id));
  const wordMap = new Map(dataset.words.map((word) => [word.id, word]));
  const sentenceClozeCache = new Map();
  const books = Array.isArray(dataset.meta.books) ? dataset.meta.books : [];
  const bookMap = new Map(books.map((book) => [book.id, book]));
  const defaultBookId = fokus?.book.id || (bookMap.has("beruf-b2") ? "beruf-b2" : books[0]?.id);
  const systemThemeMedia = window.matchMedia?.("(prefers-color-scheme: dark)");

  const elements = {
    root: document.documentElement,
    sidebar: document.getElementById("sidebar"),
    sidebarScrim: document.getElementById("sidebarScrim"),
    sidebarClose: document.getElementById("sidebarClose"),
    menuButton: document.getElementById("menuButton"),
    chapterNav: document.getElementById("chapterNav"),
    allChaptersButton: document.getElementById("allChaptersButton"),
    currentScopeLabel: document.getElementById("currentScopeLabel"),
    currentScopeTitle: document.getElementById("currentScopeTitle"),
    sidebarScopeName: document.getElementById("sidebarScopeName"),
    scopeCount: document.getElementById("scopeCount"),
    scopeMastered: document.getElementById("scopeMastered"),
    scopeVerified: document.getElementById("scopeVerified"),
    scopePercent: document.getElementById("scopePercent"),
    masteredTotal: document.getElementById("masteredTotal"),
    overallProgressBar: document.getElementById("overallProgressBar"),
    coursePercent: document.getElementById("coursePercent"),
    courseNew: document.getElementById("courseNew"),
    courseLearning: document.getElementById("courseLearning"),
    courseCompleted: document.getElementById("courseCompleted"),
    courseVerified: document.getElementById("courseVerified"),
    courseStreak: document.getElementById("courseStreak"),
    courseStreakUnit: document.getElementById("courseStreakUnit"),
    overallTotal: document.getElementById("overallTotal"),
    installButton: document.getElementById("installButton"),
    themeButton: document.getElementById("themeButton"),
    helpButton: document.getElementById("helpButton"),
    helpDialog: document.getElementById("helpDialog"),
    cardCredits: document.getElementById("cardCredits"),
    cardCreditList: document.getElementById("cardCreditList"),
    cardsTab: document.getElementById("cardsTab"),
    listTab: document.getElementById("listTab"),
    testTab: document.getElementById("testTab"),
    cardsView: document.getElementById("cardsView"),
    listView: document.getElementById("listView"),
    testView: document.getElementById("testView"),
    studyControlsSummary: document.getElementById("studyControlsSummary"),
    directionSelect: document.getElementById("directionSelect"),
    statusFilters: document.getElementById("statusFilters"),
    shuffleButton: document.getElementById("shuffleButton"),
    deckProgressBlock: document.getElementById("deckProgressBlock"),
    deckPosition: document.getElementById("deckPosition"),
    deckStatus: document.getElementById("deckStatus"),
    deckProgressBar: document.getElementById("deckProgressBar"),
    flashcardStage: document.getElementById("flashcardStage"),
    flashcard: document.getElementById("flashcard"),
    frontTags: document.getElementById("frontTags"),
    frontDirection: document.getElementById("frontDirection"),
    frontPrimary: document.getElementById("frontPrimary"),
    frontTranslationNotice: document.getElementById("frontTranslationNotice"),
    backPrimary: document.getElementById("backPrimary"),
    backTranslationNotice: document.getElementById("backTranslationNotice"),
    grammarStrip: document.getElementById("grammarStrip"),
    masteryNote: document.getElementById("masteryNote"),
    collocationText: document.getElementById("collocationText"),
    exampleText: document.getElementById("exampleText"),
    translateCollocationButton: document.getElementById("translateCollocationButton"),
    translateExampleButton: document.getElementById("translateExampleButton"),
    cardStatusChip: document.getElementById("cardStatusChip"),
    speakButton: document.getElementById("speakButton"),
    favoriteButton: document.getElementById("favoriteButton"),
    ratingPanel: document.getElementById("ratingPanel"),
    ratingPrompt: document.getElementById("ratingPrompt"),
    learningButton: document.getElementById("learningButton"),
    learningButtonLabel: document.getElementById("learningButtonLabel"),
    masteredButton: document.getElementById("masteredButton"),
    cardNavigation: document.getElementById("cardNavigation"),
    previousButton: document.getElementById("previousButton"),
    flipButton: document.getElementById("flipButton"),
    nextButton: document.getElementById("nextButton"),
    emptyState: document.getElementById("emptyState"),
    emptyStateTitle: document.getElementById("emptyStateTitle"),
    emptyStateText: document.getElementById("emptyStateText"),
    clearFilterButton: document.getElementById("clearFilterButton"),
    wordSearch: document.getElementById("wordSearch"),
    listStatusSelect: document.getElementById("listStatusSelect"),
    resetProgressButton: document.getElementById("resetProgressButton"),
    listCount: document.getElementById("listCount"),
    wordTableBody: document.getElementById("wordTableBody"),
    testSetup: document.getElementById("testSetup"),
    testSetupForm: document.getElementById("testSetupForm"),
    testStatusSelect: document.getElementById("testStatusSelect"),
    testScopeSelect: document.getElementById("testScopeSelect"),
    testLengthSelect: document.getElementById("testLengthSelect"),
    testModeSelect: document.getElementById("testModeSelect"),
    testFeedbackSelect: document.getElementById("testFeedbackSelect"),
    testAvailability: document.getElementById("testAvailability"),
    testStartButton: document.getElementById("testStartButton"),
    testBestScore: document.getElementById("testBestScore"),
    testHistoryList: document.getElementById("testHistoryList"),
    testSession: document.getElementById("testSession"),
    testQuestionPosition: document.getElementById("testQuestionPosition"),
    testRunningScore: document.getElementById("testRunningScore"),
    testCancelButton: document.getElementById("testCancelButton"),
    testProgressBar: document.getElementById("testProgressBar"),
    testQuestionCard: document.getElementById("testQuestionCard"),
    testQuestionType: document.getElementById("testQuestionType"),
    testQuestionLevel: document.getElementById("testQuestionLevel"),
    testQuestionPrompt: document.getElementById("testQuestionPrompt"),
    testQuestionCue: document.getElementById("testQuestionCue"),
    testQuestionUrdu: document.getElementById("testQuestionUrdu"),
    testAudioButton: document.getElementById("testAudioButton"),
    testChoiceList: document.getElementById("testChoiceList"),
    testAnswerField: document.getElementById("testAnswerField"),
    testAnswerLabel: document.getElementById("testAnswerLabel"),
    testAnswerInput: document.getElementById("testAnswerInput"),
    testFeedback: document.getElementById("testFeedback"),
    testFeedbackIcon: document.getElementById("testFeedbackIcon"),
    testFeedbackTitle: document.getElementById("testFeedbackTitle"),
    testFeedbackText: document.getElementById("testFeedbackText"),
    testFeedbackDetails: document.getElementById("testFeedbackDetails"),
    testSubmitButton: document.getElementById("testSubmitButton"),
    testResults: document.getElementById("testResults"),
    testResultScore: document.getElementById("testResultScore"),
    testResultHeading: document.getElementById("testResultHeading"),
    testResultSummary: document.getElementById("testResultSummary"),
    testCorrectCount: document.getElementById("testCorrectCount"),
    testAlmostCount: document.getElementById("testAlmostCount"),
    testIncorrectCount: document.getElementById("testIncorrectCount"),
    testMasterySummary: document.getElementById("testMasterySummary"),
    testMistakesList: document.getElementById("testMistakesList"),
    testRetestButton: document.getElementById("testRetestButton"),
    testMoveMistakesButton: document.getElementById("testMoveMistakesButton"),
    testNewButton: document.getElementById("testNewButton"),
    exportProgressButton: document.getElementById("exportProgressButton"),
    importProgressButton: document.getElementById("importProgressButton"),
    progressFileInput: document.getElementById("progressFileInput"),
    toast: document.getElementById("toast"),
  };

  const defaultTestPreferences = {
    status: "mastered",
    scope: "chapter",
    length: "20",
    mode: "mixed",
    feedback: "immediate",
  };

  const defaultStore = {
    cards: {},
    prefs: {
      bookId: defaultBookId,
      chapter: 1,
      startScopeVersion: START_SCOPE_VERSION,
      direction: "german",
      statusFilter: "open",
      view: "cards",
      theme: "system",
      themeModeVersion: THEME_MODE_VERSION,
    },
    activity: { lastDate: "", streak: 0 },
    tests: { preferences: { ...defaultTestPreferences }, history: [], cardStats: {} },
  };

  let store = loadStore();
  let meaningLanguage = window.getSelectedLearningLanguage?.() || "en";
  const state = {
    bookId: store.prefs.bookId,
    chapter: store.prefs.chapter,
    direction: store.prefs.direction === "meaning" ? "meaning" : "german",
    statusFilter: normalizeStudyFilter(store.prefs.statusFilter),
    listStatus: "all",
    view: ["cards", "list", "test"].includes(store.prefs.view) ? store.prefs.view : "cards",
    search: "",
    deck: [],
    currentIndex: 0,
    flipped: false,
    shuffled: false,
  };

  const testState = {
    phase: "setup",
    config: { ...store.tests.preferences },
    questions: [],
    currentIndex: 0,
    results: [],
    scopeLabel: "",
    mistakesMoved: false,
    summary: null,
  };

  let toastTimer;
  let pronunciationAudio = null;
  let pronunciationWordId = "";
  let pronunciationButton = null;
  let deferredInstallPrompt = null;
  let installGuide = null;
  let installedInThisTab = false;
  let swipeStart = null;
  let suppressCardClickUntil = 0;
  let swipeAnimating = false;
  let flipAnimationTimer;
  let testAutoAdvanceTimer;

  initialize();

  function initialize() {
    applyTheme();
    elements.directionSelect.value = state.direction;
    elements.listStatusSelect.value = state.listStatus;
    setView(state.view, false);
    rebuildDeck();
    bindEvents();
    initializeThemeSync();
    initializePwa();
    initializeNavigationTip();
    initializePronunciation();
  }

  function normalizePrefs(candidate) {
    const prefs = { ...defaultStore.prefs, ...(candidate || {}) };
    // The old app saved B2 chapter 1 even when the learner never chose a book.
    if (candidate?.startScopeVersion !== START_SCOPE_VERSION && prefs.bookId === "beruf-b2" && prefs.chapter === 1) {
      prefs.bookId = defaultBookId;
    }
    prefs.startScopeVersion = START_SCOPE_VERSION;
    if (prefs.themeModeVersion !== THEME_MODE_VERSION) {
      prefs.theme = "system";
      prefs.themeModeVersion = THEME_MODE_VERSION;
    }
    if (!["system", "light", "dark"].includes(prefs.theme)) prefs.theme = "system";
    if (!["cards", "list", "test"].includes(prefs.view)) prefs.view = "cards";
    if (prefs.bookId !== "all" && !bookMap.has(prefs.bookId)) prefs.bookId = defaultBookId;
    if (prefs.bookId === "all") {
      prefs.chapter = 0;
      return prefs;
    }
    const book = bookMap.get(prefs.bookId);
    prefs.chapter = book.chapterAliases?.[prefs.chapter] ?? prefs.chapter;
    if (prefs.chapter !== 0 && !book.chapters.some((chapter) => chapter.number === prefs.chapter)) prefs.chapter = 1;
    return prefs;
  }

  function canonicalWordId(id) {
    let current = String(id || "");
    const visited = new Set();
    while (duplicateAliases[current] && !visited.has(current)) {
      visited.add(current);
      current = String(duplicateAliases[current]);
    }
    return current;
  }

  function laterValue(left, right) {
    const leftValue = String(left || "");
    const rightValue = String(right || "");
    return rightValue > leftValue ? rightValue : leftValue;
  }

  function earlierDateKey(left, right) {
    const values = [left, right].map(String).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value));
    return values.length ? values.sort()[0] : "";
  }

  function normalizeCards(candidate) {
    const cards = {};
    if (!candidate || typeof candidate !== "object") return cards;
    for (const [id, record] of Object.entries(candidate)) {
      const canonicalId = canonicalWordId(id);
      if (!wordIds.has(canonicalId) || !record || typeof record !== "object") continue;
      const clean = {};
      if (VALID_STATUSES.has(record.status)) clean.status = record.status;
      if (record.favorite === true) clean.favorite = true;
      if (Number.isFinite(Number(record.seen))) clean.seen = Math.max(0, Number(record.seen));
      if (record.lastSeen) clean.lastSeen = String(record.lastSeen);
      if (record.lastReviewed) clean.lastReviewed = String(record.lastReviewed);
      if (!Object.keys(clean).length) continue;
      const previous = cards[canonicalId] || {};
      const statuses = [previous.status, clean.status].filter(Boolean);
      cards[canonicalId] = {
        ...(statuses.length ? { status: statuses.includes("learning") ? "learning" : "mastered" } : {}),
        ...(previous.favorite || clean.favorite ? { favorite: true } : {}),
        ...(previous.seen !== undefined || clean.seen !== undefined ? { seen: Math.max(Number(previous.seen) || 0, Number(clean.seen) || 0) } : {}),
        ...(laterValue(previous.lastSeen, clean.lastSeen) ? { lastSeen: laterValue(previous.lastSeen, clean.lastSeen) } : {}),
        ...(laterValue(previous.lastReviewed, clean.lastReviewed) ? { lastReviewed: laterValue(previous.lastReviewed, clean.lastReviewed) } : {}),
      };
    }
    return cards;
  }

  function mergeTestStats(existing, incoming) {
    if (!existing) return incoming;
    const latest = String(incoming.lastTested || "") >= String(existing.lastTested || "") ? incoming.mastery : existing.mastery;
    const left = normalizeMastery(existing.mastery);
    const right = normalizeMastery(incoming.mastery);
    const evidence = {};
    for (const key of ASSESSMENT_EVIDENCE_KEYS) {
      if (left.evidence[key] || right.evidence[key]) evidence[key] = true;
    }
    const mastery = normalizeMastery({
      ...latest,
      stage: Math.max(left.stage, right.stage),
      correctDays: [...new Set([...left.correctDays, ...right.correctDays])].sort().slice(-20),
      modes: [...new Set([...left.modes, ...right.modes])],
      nextReviewDate: earlierDateKey(left.nextReviewDate, right.nextReviewDate),
      lastAttemptDate: laterValue(left.lastAttemptDate, right.lastAttemptDate),
      evidence,
      articleEvidence: evidence.article === true,
      verifiedAt: laterValue(left.verifiedAt, right.verifiedAt),
    });
    return {
      attempts: existing.attempts + incoming.attempts,
      correct: existing.correct + incoming.correct,
      almost: existing.almost + incoming.almost,
      incorrect: existing.incorrect + incoming.incorrect,
      lastTested: laterValue(existing.lastTested, incoming.lastTested),
      mastery,
    };
  }

  function normalizeTests(candidate) {
    const source = candidate && typeof candidate === "object" ? candidate : {};
    const rawPreferences = source.preferences && typeof source.preferences === "object" ? source.preferences : {};
    const preferences = { ...defaultTestPreferences, ...rawPreferences };
    if (!TEST_CARD_SELECTIONS.has(preferences.status)) preferences.status = "mastered";
    if (!["chapter", "book", "all"].includes(preferences.scope)) preferences.scope = "chapter";
    if (!["10", "20", "50", "all"].includes(String(preferences.length))) preferences.length = "20";
    preferences.length = String(preferences.length);
    if (preferences.mode === "reverse") preferences.mode = "sentence";
    if (!TEST_MODES.has(preferences.mode)) preferences.mode = "mixed";
    if (!["immediate", "end"].includes(preferences.feedback)) preferences.feedback = "immediate";

    const history = Array.isArray(source.history) ? source.history.slice(0, TEST_HISTORY_LIMIT).map((entry) => ({
      id: String(entry?.id || ""),
      completedAt: String(entry?.completedAt || ""),
      scope: String(entry?.scope || "Test"),
      mode: STORED_TEST_MODES.has(entry?.mode) ? entry.mode : "mixed",
      count: Math.max(0, Number(entry?.count) || 0),
      correct: Math.max(0, Number(entry?.correct) || 0),
      almost: Math.max(0, Number(entry?.almost) || 0),
      incorrect: Math.max(0, Number(entry?.incorrect) || 0),
      percent: Math.max(0, Math.min(100, Number(entry?.percent) || 0)),
    })).filter((entry) => entry.count > 0) : [];

    const cardStats = {};
    if (source.cardStats && typeof source.cardStats === "object") {
      for (const [id, stats] of Object.entries(source.cardStats)) {
        const canonicalId = canonicalWordId(id);
        if (!wordIds.has(canonicalId) || !stats || typeof stats !== "object") continue;
        const normalizedStats = {
          attempts: Math.max(0, Number(stats.attempts) || 0),
          correct: Math.max(0, Number(stats.correct) || 0),
          almost: Math.max(0, Number(stats.almost) || 0),
          incorrect: Math.max(0, Number(stats.incorrect) || 0),
          lastTested: String(stats.lastTested || ""),
          mastery: normalizeMastery(stats.mastery),
        };
        cardStats[canonicalId] = mergeTestStats(cardStats[canonicalId], normalizedStats);
      }
    }
    return { preferences, history, cardStats };
  }

  function normalizeMastery(candidate) {
    const source = candidate && typeof candidate === "object" ? candidate : {};
    const stage = Math.max(0, Math.min(5, Math.floor(Number(source.stage) || 0)));
    const correctDays = Array.isArray(source.correctDays)
      ? [...new Set(source.correctDays.map(String).filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value)))].sort().slice(-20)
      : [];
    const modes = Array.isArray(source.modes)
      ? [...new Set(source.modes.filter((mode) => STORED_TEST_MODES.has(mode) && mode !== "mixed"))]
      : [];
    const recentQualities = Array.isArray(source.recentQualities)
      ? source.recentQualities.filter((quality) => ["correct", "almost", "incorrect"].includes(quality)).slice(-2)
      : [];
    const evidence = {};
    const hasStoredEvidence = source.evidence && typeof source.evidence === "object";
    if (hasStoredEvidence) {
      for (const key of ASSESSMENT_EVIDENCE_KEYS) {
        if (source.evidence[key] === true) evidence[key] = true;
      }
    }
    // Older app versions stored only broad test modes. Keep credit where the
    // recorded mode proves a skill, but leave ambiguous grammar fields open.
    if (!hasStoredEvidence) {
      if (modes.includes("choice") || modes.includes("reverse")) evidence.meaning = true;
      if (modes.includes("write")) evidence.german = true;
      if (modes.includes("listening")) evidence.listening = true;
      if (modes.includes("sentence")) evidence.sentenceChoice = true;
      if (source.articleEvidence === true) evidence.article = true;
    }
    return {
      stage,
      correctDays,
      modes,
      recentQualities,
      nextReviewDate: /^\d{4}-\d{2}-\d{2}$/.test(String(source.nextReviewDate || "")) ? String(source.nextReviewDate) : "",
      lastAttemptDate: /^\d{4}-\d{2}-\d{2}$/.test(String(source.lastAttemptDate || "")) ? String(source.lastAttemptDate) : "",
      evidence,
      articleEvidence: evidence.article === true,
      verifiedAt: String(source.verifiedAt || ""),
    };
  }

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!parsed || typeof parsed !== "object") return structuredClone(defaultStore);
      return {
        cards: normalizeCards(parsed.cards),
        prefs: normalizePrefs(parsed.prefs),
        activity: { ...defaultStore.activity, ...(parsed.activity || {}) },
        tests: normalizeTests(parsed.tests),
      };
    } catch (error) {
      return structuredClone(defaultStore);
    }
  }

  function saveStore() {
    store.prefs.bookId = state.bookId;
    store.prefs.chapter = state.chapter;
    store.prefs.direction = state.direction;
    store.prefs.statusFilter = state.statusFilter;
    store.prefs.view = state.view;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch (error) {
      showToast("Der Fortschritt konnte in diesem Browser nicht gespeichert werden.");
    }
  }

  function sanitizeImportedStore(candidate) {
    const importedCards = candidate?.payload?.cards || candidate?.cards;
    if (!importedCards || typeof importedCards !== "object") throw new Error("Keine Kartendaten gefunden");
    const cards = normalizeCards(importedCards);
    const source = candidate?.payload || candidate;
    return {
      cards,
      prefs: normalizePrefs(source.prefs),
      activity: { ...defaultStore.activity, ...(source.activity || {}) },
      tests: normalizeTests(source.tests),
    };
  }

  function getRecord(id) {
    return store.cards[canonicalWordId(id)] || {};
  }

  function getStatus(id) {
    return VALID_STATUSES.has(getRecord(id).status) ? getRecord(id).status : "new";
  }

  function getMastery(id) {
    return normalizeMastery(store.tests.cardStats[id]?.mastery);
  }

  function hasNounGrammar(word) {
    return word?.wordType === "Noun" || word?.wordType === "Noun plural";
  }

  function assessmentRequirements(word) {
    if (!word) return [];
    const hasSentenceTest = Boolean(buildSentenceCloze(word));
    const nounGrammar = hasNounGrammar(word);
    return [
      meaningCanBeTested(word) ? { key: "meaning", label: ASSESSMENT_EVIDENCE_LABELS.meaning } : null,
      meaningCanBeTested(word) ? { key: "german", label: ASSESSMENT_EVIDENCE_LABELS.german } : null,
      word.hasRecording !== false ? { key: "listening", label: ASSESSMENT_EVIDENCE_LABELS.listening } : null,
      nounGrammar && word.article ? { key: "article", label: ASSESSMENT_EVIDENCE_LABELS.article } : null,
      nounGrammar && word.plural ? { key: "plural", label: ASSESSMENT_EVIDENCE_LABELS.plural } : null,
      word.preposition ? { key: "preposition", label: ASSESSMENT_EVIDENCE_LABELS.preposition } : null,
      word.case ? { key: "case", label: ASSESSMENT_EVIDENCE_LABELS.case } : null,
      word.auxiliary ? { key: "auxiliary", label: ASSESSMENT_EVIDENCE_LABELS.auxiliary } : null,
      word.preterite ? { key: "preterite", label: ASSESSMENT_EVIDENCE_LABELS.preterite } : null,
      word.perfect ? { key: "perfect", label: ASSESSMENT_EVIDENCE_LABELS.perfect } : null,
      hasSentenceTest ? { key: "sentenceChoice", label: ASSESSMENT_EVIDENCE_LABELS.sentenceChoice } : null,
      hasSentenceTest ? { key: "sentenceWrite", label: ASSESSMENT_EVIDENCE_LABELS.sentenceWrite } : null,
    ].filter(Boolean);
  }

  function meaningCanBeTested(word) {
    return Boolean(word.english) && word.englishSource !== "Automatischer Lernentwurf";
  }

  function missingAssessmentRequirements(mastery, word) {
    return assessmentRequirements(word).filter((requirement) => mastery.evidence[requirement.key] !== true);
  }

  function masteryQualifies(mastery, word) {
    const hasTwoRecentCorrect = mastery.recentQualities.length === 2 && mastery.recentQualities.every((quality) => quality === "correct");
    const requirements = assessmentRequirements(word);
    const hasAllEvidence = requirements.length > 0 && requirements.every(({ key }) => mastery.evidence[key] === true);
    return mastery.stage >= 3 && mastery.correctDays.length >= 3 && hasTwoRecentCorrect && hasAllEvidence;
  }

  function isVerifiedMastery(id) {
    if (getStatus(id) !== "mastered") return false;
    const word = wordMap.get(id);
    return masteryQualifies(getMastery(id), word);
  }

  function getDisplayStatus(id) {
    return isVerifiedMastery(id) ? "verified" : getStatus(id);
  }

  function isMasteryReviewDue(id, date = new Date()) {
    const mastery = getMastery(id);
    return mastery.stage > 0 && Boolean(mastery.nextReviewDate && mastery.nextReviewDate <= localDateKey(date));
  }

  function statusLabel(status) {
    if (status === "verified") return "Beherrscht";
    if (status === "mastered") return "Erledigt";
    if (status === "learning") return "Noch üben";
    return "Neu";
  }

  function normalizeStudyFilter(filter) {
    if (filter === "all") return "open";
    return ["open", "new", "learning", "mastered", "verified", "favorite"].includes(filter) ? filter : "open";
  }

  function wordOccurrences(word) {
    return Array.isArray(word?.occurrences) && word.occurrences.length
      ? word.occurrences
      : [{ id: word.id, bookId: word.bookId, chapter: word.chapter, order: 0 }];
  }

  function wordOccursIn(word, bookId, chapter = 0) {
    return wordOccurrences(word).some((item) => item.bookId === bookId && (!chapter || item.chapter === chapter));
  }

  function occurrenceFor(word, bookId = state.bookId, chapter = state.chapter) {
    const occurrences = wordOccurrences(word);
    if (bookId !== "all") {
      return occurrences.find((item) => item.bookId === bookId && (!chapter || item.chapter === chapter))
        || occurrences.find((item) => item.bookId === bookId)
        || occurrences[0];
    }
    return occurrences[0];
  }

  function occurrenceOrder(word, bookId, chapter = 0) {
    return occurrenceFor(word, bookId, chapter)?.order ?? Number.MAX_SAFE_INTEGER;
  }

  function sharesOccurrenceChapter(left, right) {
    const rightLocations = new Set(wordOccurrences(right).map((item) => `${item.bookId}:${item.chapter}`));
    return wordOccurrences(left).some((item) => rightLocations.has(`${item.bookId}:${item.chapter}`));
  }

  function chapterLabel(book, number) {
    const chapter = book?.chapters.find((item) => item.number === number);
    return chapter?.kind === "extras" ? chapter.title : `Kapitel ${number}`;
  }

  function wordLocationText(word) {
    const occurrence = occurrenceFor(word);
    const book = bookMap.get(occurrence.bookId);
    const relevantOccurrences = state.bookId === "all"
      ? wordOccurrences(word)
      : wordOccurrences(word).filter((item) => item.bookId === state.bookId);
    const otherCount = relevantOccurrences.length - 1;
    return `${book?.shortTitle || "Aspekte Beruf"} · ${chapterLabel(book, occurrence.chapter)}${otherCount ? ` · +${otherCount} weitere Fundstelle${otherCount === 1 ? "" : "n"}` : ""}`;
  }

  function getScopeWords() {
    if (state.bookId === "all") return dataset.words;
    return dataset.words
      .filter((word) => wordOccursIn(word, state.bookId, state.chapter))
      .sort((left, right) => occurrenceOrder(left, state.bookId, state.chapter) - occurrenceOrder(right, state.bookId, state.chapter));
  }

  function matchesStatus(word, filter) {
    const record = getRecord(word.id);
    if (filter === "favorite") return record.favorite === true;
    if (filter === "open") return getStatus(word.id) !== "mastered";
    if (filter === "new") return getStatus(word.id) === "new";
    if (filter === "learning") return getStatus(word.id) === "learning";
    if (filter === "mastered") return getStatus(word.id) === "mastered" && !isVerifiedMastery(word.id);
    if (filter === "verified") return isVerifiedMastery(word.id);
    return true;
  }

  function matchesStudyFilter(word, filter) {
    if (filter === "favorite") return getRecord(word.id).favorite === true && getStatus(word.id) !== "mastered";
    return matchesStatus(word, filter);
  }

  function rebuildDeck(options = {}) {
    const previousId = options.preserveCurrent ? currentWord()?.id : null;
    const previousIndex = state.currentIndex;
    state.deck = getScopeWords().filter((word) => matchesStudyFilter(word, state.statusFilter));
    if (state.shuffled) shuffleArray(state.deck);
    const preservedIndex = previousId ? state.deck.findIndex((word) => word.id === previousId) : -1;
    state.currentIndex = preservedIndex >= 0 ? preservedIndex : Math.min(previousIndex, Math.max(0, state.deck.length - 1));
    if (!options.preserveIndex) state.currentIndex = preservedIndex >= 0 ? preservedIndex : 0;
    state.flipped = false;
    renderShell();
    renderStudy();
    if (state.view === "list") renderList();
    if (state.view === "test" && testState.phase === "setup") renderTestSetup();
    saveStore();
  }

  function shuffleArray(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }
    return items;
  }

  function currentWord() {
    return state.deck[state.currentIndex] || null;
  }

  function renderShell() {
    renderHeader();
    renderStats();
    renderChapters();
    elements.directionSelect.value = state.direction;
    elements.statusFilters.querySelectorAll("[data-filter]").forEach((button) => {
      const active = button.dataset.filter === state.statusFilter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderStudyControlsSummary();
  }

  function renderStudyControlsSummary() {
    const directionLabel = state.direction === "meaning" ? "Bedeutung → Deutsch" : "Deutsch → Bedeutung";
    const filterLabels = { open: "Offen", new: "Neu", learning: "Üben", mastered: "Erledigt", verified: "Beherrscht", favorite: "★ Favoriten" };
    elements.studyControlsSummary.textContent = `${directionLabel} · ${filterLabels[state.statusFilter] || "Offen"}`;
  }

  function renderHeader() {
    if (state.bookId === "all") {
      elements.currentScopeLabel.textContent = "Gesamte Bibliothek";
      elements.currentScopeTitle.textContent = "Beide Aspekte-Beruf-Bücher";
      elements.sidebarScopeName.textContent = "Alle Bücher und Kapitel";
      return;
    }
    const book = bookMap.get(state.bookId);
    const chapter = book?.chapters.find((item) => item.number === state.chapter);
    if (chapter) {
      elements.currentScopeLabel.textContent = `${book.shortTitle} · ${chapterLabel(book, chapter.number)}`;
      elements.currentScopeTitle.textContent = chapter.title;
      elements.sidebarScopeName.textContent = `${book.shortTitle} · ${chapterLabel(book, chapter.number)}`;
      return;
    }
    elements.currentScopeLabel.textContent = book?.shortTitle || "Aspekte Beruf";
    elements.currentScopeTitle.textContent = `Alle ${book?.chapters.length || 0} Kapitel`;
    elements.sidebarScopeName.textContent = `${book?.shortTitle || "Buch"} · Alle Kapitel`;
  }

  function renderStats() {
    const totalCompleted = dataset.words.filter((word) => getStatus(word.id) === "mastered").length;
    const totalVerified = dataset.words.filter((word) => isVerifiedMastery(word.id)).length;
    const totalMastered = totalCompleted - totalVerified;
    const totalLearning = dataset.words.filter((word) => getStatus(word.id) === "learning").length;
    const totalNew = dataset.words.length - totalCompleted - totalLearning;
    const scopeWords = getScopeWords();
    const scopeCompleted = scopeWords.filter((word) => getStatus(word.id) === "mastered").length;
    const scopeVerified = scopeWords.filter((word) => isVerifiedMastery(word.id)).length;
    const scopeMastered = scopeCompleted - scopeVerified;
    const scopePercent = scopeWords.length ? Math.round((scopeCompleted / scopeWords.length) * 100) : 0;
    const totalPercentExact = (totalCompleted / dataset.words.length) * 100;
    const totalPercent = totalCompleted > 0 && totalPercentExact < 1 ? Number(totalPercentExact.toFixed(1)) : Math.round(totalPercentExact);
    elements.masteredTotal.textContent = String(totalCompleted);
    elements.overallProgressBar.style.width = `${totalPercent}%`;
    elements.coursePercent.textContent = `${totalPercent}%`;
    elements.courseNew.textContent = String(totalNew);
    elements.courseLearning.textContent = String(totalLearning);
    elements.courseCompleted.textContent = String(totalMastered);
    elements.courseVerified.textContent = String(totalVerified);
    elements.overallTotal.textContent = String(dataset.words.length);
    const streak = Number(store.activity.streak) || 0;
    elements.courseStreak.textContent = String(streak);
    elements.courseStreakUnit.textContent = streak === 1 ? "Tag" : "Tage";
    elements.scopeCount.textContent = String(scopeWords.length);
    elements.scopeMastered.textContent = String(scopeMastered);
    elements.scopeVerified.textContent = String(scopeVerified);
    elements.scopePercent.textContent = `${scopePercent}%`;
  }

  function renderChapters() {
    elements.chapterNav.innerHTML = books.map((book) => {
      const bookWords = dataset.words.filter((word) => wordOccursIn(word, book.id));
      const bookCompleted = bookWords.filter((word) => getStatus(word.id) === "mastered").length;
      const bookVerified = bookWords.filter((word) => isVerifiedMastery(word.id)).length;
      const bookMastered = bookCompleted - bookVerified;
      const bookPercent = book.count ? Math.round((bookCompleted / book.count) * 100) : 0;
      const activeBook = state.bookId === book.id;
      const chapters = book.chapters.map((chapter) => {
        const words = bookWords.filter((word) => wordOccursIn(word, book.id, chapter.number));
        const completed = words.filter((word) => getStatus(word.id) === "mastered").length;
        const verified = words.filter((word) => isVerifiedMastery(word.id)).length;
        const mastered = completed - verified;
        const percent = chapter.count ? Math.round((completed / chapter.count) * 100) : 0;
        const active = activeBook && state.chapter === chapter.number;
        return `
          <button class="chapter-button${active ? " is-active" : ""}" type="button" data-book="${escapeHtml(book.id)}" data-chapter="${chapter.number}" aria-current="${active ? "page" : "false"}">
            <span class="chapter-number" aria-hidden="true">${chapter.kind === "extras" ? "+" : String(chapter.number).padStart(2, "0")}</span>
            <span class="chapter-copy"><strong>${escapeHtml(chapter.title)}</strong><span>${chapter.count} Karten · ${mastered} erledigt · ${verified} beherrscht</span></span>
            <span class="chapter-percent">${percent}%</span>
          </button>`;
      }).join("");
      const allActive = activeBook && state.chapter === 0;
      return `
        <details class="book-group"${activeBook ? " open" : ""}>
          <summary class="book-summary">
            <span class="book-summary__copy"><strong>${escapeHtml(book.title)}</strong><span>${book.count} Karten · ${bookMastered} erledigt · ${bookVerified} beherrscht</span></span>
            <span class="book-summary__percent">${bookPercent}%</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>
          </summary>
          <div class="book-chapters">
            <button class="book-all-button${allActive ? " is-active" : ""}" type="button" data-book="${escapeHtml(book.id)}" data-chapter="0">
              <span>Alle Kapitel dieses Buchs</span><strong>${book.count}</strong>
            </button>
            ${chapters}
          </div>
        </details>`;
    }).join("");
    elements.allChaptersButton.classList.toggle("is-active", state.bookId === "all");
  }

  function cardMeaning(word) {
    const localized = meaningLanguage === "en" ? "" : word.translations?.[meaningLanguage];
    if (typeof localized === "string" && localized.trim()) return { text: localized.trim(), lang: meaningLanguage };
    if (meaningLanguage === "ur" && word.urdu?.trim()) return { text: word.urdu.trim(), lang: "ur" };
    const generated = window.BERUF_CARD_MEANINGS?.[meaningLanguage]?.[word.id];
    if (generated) return { text: generated, lang: meaningLanguage, note: "Automatisch übersetzt" };
    return {
      text: word.english || "",
      lang: "en",
      note: word.englishSource === "Automatischer Lernentwurf" ? "Automatischer Übersetzungsentwurf" : "",
    };
  }

  function setCardText(element, text, lang) {
    element.textContent = text;
    element.lang = lang;
    element.dir = lang === "ur" || lang === "fa" ? "rtl" : "ltr";
  }

  function renderStudy() {
    const word = currentWord();
    const hasWord = Boolean(word);
    if (!hasWord || pronunciationWordId && pronunciationWordId !== word.id) stopPronunciation();
    elements.flashcardStage.hidden = !hasWord;
    elements.deckProgressBlock.hidden = !hasWord;
    elements.ratingPanel.hidden = !hasWord;
    elements.cardNavigation.hidden = !hasWord;
    elements.emptyState.hidden = hasWord;
    if (!word) {
      renderEmptyState();
      return;
    }

    const status = getStatus(word.id);
    const displayStatus = getDisplayStatus(word.id);
    elements.deckPosition.textContent = `Karte ${state.currentIndex + 1} von ${state.deck.length}`;
    elements.deckStatus.textContent = statusLabel(displayStatus);
    elements.deckProgressBar.style.width = `${((state.currentIndex + 1) / state.deck.length) * 100}%`;
    const occurrence = occurrenceFor(word);
    const book = bookMap.get(occurrence.bookId);
    const occurrenceCount = wordOccurrences(word).length;
    elements.frontTags.innerHTML = [
      `<span class="meta-tag">${escapeHtml(book?.shortTitle || "Aspekte Beruf")}</span>`,
      `<span class="meta-tag">${escapeHtml(chapterLabel(book, occurrence.chapter))}</span>`,
      occurrenceCount > 1 ? `<span class="meta-tag">${occurrenceCount} Fundstellen · 1 Karte</span>` : "",
      word.cefr ? `<span class="meta-tag meta-tag--level">${escapeHtml(word.cefr)}</span>` : "",
      `<span class="meta-tag">${escapeHtml(word.wordType || "Wortschatz")}</span>`,
    ].filter(Boolean).join("");

    elements.speakButton.hidden = word.hasRecording === false;
    const meaning = cardMeaning(word);
    const germanFirst = state.direction === "german" || !meaning.text;
    if (germanFirst) {
      elements.frontDirection.textContent = "Was bedeutet dieses Wort?";
      setCardText(elements.frontPrimary, word.german, "de");
      setCardText(elements.backPrimary, meaning.text || "Bedeutung noch offen", meaning.text ? meaning.lang : "de");
    } else {
      elements.frontDirection.textContent = "Wie heißt das auf Deutsch?";
      setCardText(elements.frontPrimary, meaning.text, meaning.lang);
      setCardText(elements.backPrimary, word.german, "de");
    }
    elements.frontTranslationNotice.textContent = germanFirst ? "" : meaning.note || "";
    elements.frontTranslationNotice.hidden = germanFirst || !meaning.note;
    elements.backTranslationNotice.textContent = germanFirst ? meaning.note || "" : "";
    elements.backTranslationNotice.hidden = !germanFirst || !meaning.note;
    elements.collocationText.textContent = word.collocation || "—";
    const exampleWord = wordForBook(word, occurrence.bookId);
    elements.exampleText.textContent = exampleWord.example || "—";
    updateTranslationLink(elements.translateCollocationButton, word.collocation, "Kollokation");
    updateTranslationLink(elements.translateExampleButton, exampleWord.example, "Beispielsatz");
    elements.grammarStrip.innerHTML = grammarChips(word).join("");
    elements.cardStatusChip.textContent = statusLabel(displayStatus);
    elements.cardStatusChip.dataset.status = displayStatus;
    const masteryText = masteryProgressText(word.id);
    elements.cardStatusChip.title = masteryText;
    elements.masteryNote.textContent = masteryText;
    elements.masteryNote.dataset.status = displayStatus;
    const isMastered = status === "mastered";
    elements.ratingPrompt.textContent = isMastered ? "Möchtest du dieses Wort wieder in den Lernstapel aufnehmen?" : "Wie gut kanntest du die Antwort?";
    elements.learningButtonLabel.textContent = isMastered ? "Wieder lernen" : "Noch üben";
    elements.masteredButton.hidden = isMastered;
    elements.favoriteButton.classList.toggle("is-favorite", getRecord(word.id).favorite === true);
    elements.favoriteButton.setAttribute("aria-label", getRecord(word.id).favorite ? "Favorit entfernen" : "Als Favorit markieren");
    elements.previousButton.disabled = state.currentIndex <= 0;
    elements.nextButton.disabled = state.currentIndex >= state.deck.length - 1;
    setFlipped(state.flipped, false);
  }

  function renderCardCredits() {
    elements.cardCredits.open = false;
    elements.cardCreditList.replaceChildren();
    const word = state.view === "cards" ? currentWord() : null;
    if (word) {
      const meaning = cardMeaning(word);
      const source = wordForBook(word, occurrenceFor(word).bookId).exampleSource;
      const exampleCredit = source?.printedPage ? `Fokus Deutsch C1 · S. ${source.printedPage}`
        : [source?.source, source?.author].filter(Boolean).join(" · ");
      const rows = [
        ["Bedeutung", meaning.note || (meaning.lang === "en" ? word.englishSource : "")],
        ["Kollokation", word.collocationSource],
        ["Beispielsatz", exampleCredit, source?.url],
      ];
      for (const [label, credit, url] of rows) {
        if (!credit) continue;
        const title = document.createElement("dt");
        title.textContent = label;
        const value = document.createElement("dd");
        if (/^https?:\/\//i.test(url || "")) {
          const link = document.createElement("a");
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = credit;
          value.append(link);
        } else {
          value.textContent = credit;
        }
        elements.cardCreditList.append(title, value);
      }
    }
    elements.cardCredits.hidden = !elements.cardCreditList.childElementCount;
  }

  function updateTranslationLink(link, text, label) {
    const sourceText = String(text || "").trim();
    const hasText = Boolean(sourceText && sourceText !== "—");
    link.hidden = !hasText;
    if (!hasText) {
      link.removeAttribute("href");
      return;
    }

    const params = new URLSearchParams({
      sl: "de",
      tl: "en",
      text: sourceText,
      op: "translate",
    });
    link.href = `https://translate.google.com/?${params.toString()}`;
    link.setAttribute("aria-label", `${label} auf Englisch übersetzen`);
  }

  function renderEmptyState() {
    if (state.statusFilter === "open") {
      elements.emptyStateTitle.textContent = "Kapitel geschafft!";
      elements.emptyStateText.textContent = "Alle Wörter in dieser Auswahl sind als erledigt markiert.";
      elements.clearFilterButton.textContent = "Erledigte Karten ansehen";
      elements.clearFilterButton.dataset.targetFilter = "mastered";
      return;
    }
    if (state.statusFilter === "mastered") {
      elements.emptyStateTitle.textContent = "Noch keine erledigten Karten.";
      elements.emptyStateText.textContent = "Markiere gelernte Wörter als erledigt. Sie verschwinden dann aus dem offenen Lernstapel.";
      elements.clearFilterButton.textContent = "Offene Karten lernen";
      elements.clearFilterButton.dataset.targetFilter = "open";
      return;
    }
    if (state.statusFilter === "verified") {
      elements.emptyStateTitle.textContent = "Noch kein Wort ist sicher beherrscht.";
      elements.emptyStateText.textContent = "Dafür müssen alle Wissensbereiche der Karte exakt bestätigt sein, verteilt auf mindestens drei Lerntage.";
      elements.clearFilterButton.textContent = "Offene Karten lernen";
      elements.clearFilterButton.dataset.targetFilter = "open";
      return;
    }
    elements.emptyStateTitle.textContent = "Hier ist gerade keine Karte.";
    elements.emptyStateText.textContent = "Ändere den Filter oder wähle ein anderes Kapitel.";
    elements.clearFilterButton.textContent = "Offene Karten zeigen";
    elements.clearFilterButton.dataset.targetFilter = "open";
  }

  function grammarChips(word) {
    const items = [
      ["Typ", word.wordType],
      ["Niveau", word.cefr],
      ["Artikel", word.article],
      ["Plural", word.plural],
      ["Präp.", word.preposition],
      ["Kasus", word.case],
      ["Hilfsverb", word.auxiliary],
      ["Präteritum", word.preterite],
      ["Perfekt", word.perfect],
    ].filter(([, value]) => value);
    return items.map(([label, value]) => `<span class="grammar-chip"><strong>${escapeHtml(label)}:</strong>${escapeHtml(value)}</span>`);
  }

  function masteryProgressText(id, masteryOverride = null) {
    const word = wordMap.get(id);
    const mastery = masteryOverride ? normalizeMastery(masteryOverride) : getMastery(id);
    if (masteryQualifies(mastery, word)) {
      const due = mastery.nextReviewDate && mastery.nextReviewDate <= localDateKey(new Date());
      return due
        ? "Beherrscht · Wiederholung jetzt fällig"
        : `Beherrscht · nächste Wiederholung ${formatDateKey(mastery.nextReviewDate)}`;
    }
    const requirements = assessmentRequirements(word);
    const missing = missingAssessmentRequirements(mastery, word);
    const evidenceCount = requirements.length - missing.length;
    const missingLabels = missing.slice(0, 3).map((item) => item.label);
    const remainingCount = missing.length - missingLabels.length;
    const evidencePart = ` · ${evidenceCount}/${requirements.length} Wissensbereiche`;
    const openPart = missing.length
      ? ` · offen: ${missingLabels.join(", ")}${remainingCount > 0 ? ` +${remainingCount}` : ""}`
      : "";
    const duePart = mastery.stage > 0 && mastery.nextReviewDate
      ? mastery.nextReviewDate <= localDateKey(new Date()) ? " · Wiederholung fällig" : ` · weiter ab ${formatDateKey(mastery.nextReviewDate)}`
      : "";
    return `Lernnachweis: ${Math.min(mastery.stage, 3)}/3 Tage${evidencePart}${openPart}${duePart}`;
  }

  function formatDateKey(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return "noch nicht geplant";
    const [year, month, day] = value.split("-").map(Number);
    return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(year, month - 1, day));
  }

  function clearMasteryProgress(id) {
    const stats = store.tests.cardStats[id];
    if (!stats) return;
    stats.mastery = normalizeMastery(null);
  }

  function setFlipped(flipped, announce = true) {
    if (!currentWord()) return;
    state.flipped = Boolean(flipped);
    elements.flashcard.classList.toggle("is-flipped", state.flipped);
    elements.flashcard.setAttribute("aria-pressed", String(state.flipped));
    elements.flashcard.setAttribute("aria-label", state.flipped ? "Antwort sichtbar; zur Vorderseite umdrehen" : "Lernkarte umdrehen");
    elements.ratingPanel.classList.toggle("is-ready", state.flipped);
    elements.flipButton.textContent = state.flipped ? "Vorderseite zeigen" : "Karte umdrehen";
    if (state.flipped && announce) markSeen(currentWord());
  }

  function flipCard() {
    setFlipped(!state.flipped);
    clearTimeout(flipAnimationTimer);
    elements.flashcard.classList.remove("is-flip-animating");
    void elements.flashcard.offsetWidth;
    elements.flashcard.classList.add("is-flip-animating");
    flipAnimationTimer = setTimeout(() => elements.flashcard.classList.remove("is-flip-animating"), 560);
  }

  function markSeen(word) {
    if (!word) return;
    const record = { ...getRecord(word.id) };
    record.seen = (Number(record.seen) || 0) + 1;
    record.lastSeen = new Date().toISOString();
    store.cards[word.id] = record;
    recordActivity();
    saveStore();
    renderStats();
  }

  function recordActivity() {
    const today = localDateKey(new Date());
    if (store.activity.lastDate === today) return;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    store.activity.streak = store.activity.lastDate === localDateKey(yesterday) ? (Number(store.activity.streak) || 0) + 1 : 1;
    store.activity.lastDate = today;
  }

  function localDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function setCardStatus(status) {
    const word = currentWord();
    if (!word || !VALID_STATUSES.has(status)) return;
    const record = { ...getRecord(word.id), status, lastReviewed: new Date().toISOString() };
    store.cards[word.id] = record;
    if (status === "learning") clearMasteryProgress(word.id);
    recordActivity();
    saveStore();
    showToast(status === "mastered" ? "Als erledigt markiert und aus dem Lernstapel entfernt." : "Wieder in den Lernstapel aufgenommen.");

    const previousIndex = state.currentIndex;
    if (!matchesStudyFilter(word, state.statusFilter)) {
      state.deck.splice(previousIndex, 1);
      state.currentIndex = Math.min(previousIndex, Math.max(0, state.deck.length - 1));
    } else if (previousIndex < state.deck.length - 1) {
      state.currentIndex += 1;
    }
    state.flipped = false;
    renderShell();
    renderStudy();
    if (state.view === "list") renderList();
  }

  function toggleFavorite() {
    const word = currentWord();
    if (!word) return;
    const record = { ...getRecord(word.id), favorite: getRecord(word.id).favorite !== true };
    if (!record.favorite) delete record.favorite;
    if (Object.keys(record).length) store.cards[word.id] = record;
    else delete store.cards[word.id];
    saveStore();
    showToast(record.favorite ? "Zu Favoriten hinzugefügt." : "Aus Favoriten entfernt.");
    if (state.statusFilter === "favorite" && !record.favorite) {
      rebuildDeck({ preserveIndex: true });
    } else {
      renderStudy();
      renderChapters();
      if (state.view === "list") renderList();
    }
  }

  function moveCard(offset) {
    const nextIndex = state.currentIndex + offset;
    if (nextIndex < 0 || nextIndex >= state.deck.length) return;
    state.currentIndex = nextIndex;
    state.flipped = false;
    renderStudy();
    elements.flashcard.focus({ preventScroll: true });
  }

  async function speakCurrentWord() {
    const word = currentWord();
    if (word?.hasRecording === false) return;
    if (!word || typeof Audio !== "function") {
      showToast("Die deutsche Aussprache wird von diesem Browser nicht unterstützt.");
      return;
    }
    await playPronunciation(word.id, elements.speakButton);
  }

  async function playPronunciation(wordId, button) {
    if (!wordId || typeof Audio !== "function") {
      showToast("Die deutsche Aussprache wird von diesem Browser nicht unterstützt.");
      return;
    }
    stopPronunciation();
    const audio = new Audio(`${PRONUNCIATION_BASE_PATH}/${encodeURIComponent(wordId)}.mp3`);
    pronunciationAudio = audio;
    pronunciationWordId = wordId;
    pronunciationButton = button || null;
    audio.preload = "auto";
    pronunciationButton?.classList.add("is-playing");
    pronunciationButton?.setAttribute("aria-busy", "true");

    let settled = false;
    const finish = (failed = false) => {
      if (settled) return;
      settled = true;
      if (pronunciationAudio !== audio) return;
      pronunciationAudio = null;
      pronunciationWordId = "";
      pronunciationButton?.classList.remove("is-playing");
      pronunciationButton?.removeAttribute("aria-busy");
      pronunciationButton = null;
      if (failed) showToast("Die Aussprache-Datei konnte nicht geladen werden.");
    };

    audio.addEventListener("ended", () => finish(), { once: true });
    audio.addEventListener("error", () => finish(true), { once: true });
    try {
      await audio.play();
    } catch (error) {
      finish(true);
    }
  }

  function stopPronunciation() {
    const audio = pronunciationAudio;
    pronunciationAudio = null;
    pronunciationWordId = "";
    pronunciationButton?.classList.remove("is-playing");
    pronunciationButton?.removeAttribute("aria-busy");
    pronunciationButton = null;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }

  function initializePronunciation() {
    if (typeof Audio !== "function") {
      elements.speakButton.disabled = true;
      elements.speakButton.title = "Audio-Wiedergabe wird von diesem Browser nicht unterstützt";
      return;
    }
    elements.speakButton.dataset.voiceLanguage = "de-DE";
    elements.speakButton.dataset.voiceName = PRONUNCIATION_VOICE;
    elements.speakButton.title = "Deutsche Aussprache – feste Neuralstimme Conrad";
    elements.speakButton.setAttribute("aria-label", "Deutsches Wort mit der Neuralstimme Conrad vorlesen");
  }

  function setScope(bookId, chapter) {
    const parsed = Number(chapter);
    if (bookId === "all") {
      state.bookId = "all";
      state.chapter = 0;
      state.shuffled = false;
      closeSidebar();
      rebuildDeck();
      return;
    }
    const book = bookMap.get(bookId);
    if (!book || (parsed !== 0 && !book.chapters.some((item) => item.number === parsed))) return;
    state.bookId = bookId;
    state.chapter = parsed;
    state.shuffled = false;
    closeSidebar();
    rebuildDeck();
  }

  function setStatusFilter(filter) {
    if (!["open", "new", "learning", "mastered", "verified", "favorite"].includes(filter)) return;
    state.statusFilter = filter;
    state.shuffled = false;
    rebuildDeck();
  }

  function setView(view, persist = true) {
    const nextView = ["cards", "list", "test"].includes(view) ? view : "cards";
    if (state.view !== nextView) stopPronunciation();
    if (nextView !== "test") clearTestAutoAdvance();
    state.view = nextView;
    const cardsActive = state.view === "cards";
    const listActive = state.view === "list";
    const testActive = state.view === "test";
    elements.cardsView.hidden = !cardsActive;
    elements.listView.hidden = !listActive;
    elements.testView.hidden = !testActive;
    elements.cardsTab.classList.toggle("is-active", cardsActive);
    elements.listTab.classList.toggle("is-active", listActive);
    elements.testTab.classList.toggle("is-active", testActive);
    elements.cardsTab.setAttribute("aria-selected", String(cardsActive));
    elements.listTab.setAttribute("aria-selected", String(listActive));
    elements.testTab.setAttribute("aria-selected", String(testActive));
    if (listActive) renderList();
    if (testActive) renderTestView();
    if (persist) saveStore();
  }

  function renderList() {
    const query = normalizeSearch(state.search);
    const words = getScopeWords().filter((word) => {
      if (!matchesStatus(word, state.listStatus)) return false;
      if (!query) return true;
      const haystack = normalizeSearch([
        word.german, word.english, word.urdu, word.collocation, word.example, word.wordType, word.cefr,
        word.plural, word.preposition, word.case, word.auxiliary, word.preterite, word.perfect,
      ].join(" "));
      return haystack.includes(query);
    });
    elements.listCount.textContent = `${words.length} ${words.length === 1 ? "Eintrag" : "Einträge"}`;
    if (!words.length) {
      elements.wordTableBody.innerHTML = '<tr><td colspan="5" style="padding:38px;text-align:center;color:var(--ink-soft)">Keine passenden Wörter gefunden.</td></tr>';
      return;
    }
    elements.wordTableBody.innerHTML = words.map((word) => {
      const status = getStatus(word.id);
      const displayStatus = getDisplayStatus(word.id);
      const record = getRecord(word.id);
      const grammar = [
        word.cefr, word.wordType, word.article ? `Artikel: ${word.article}` : "", word.plural ? `Plural: ${word.plural}` : "",
        word.auxiliary ? `Hilfsverb: ${word.auxiliary}` : "", word.preterite ? `Präteritum: ${word.preterite}` : "",
        word.perfect ? `Perfekt: ${word.perfect}` : "",
      ].filter(Boolean);
      const statusAction = status === "mastered" ? "Wieder in den Lernstapel aufnehmen" : "Als erledigt markieren";
      return `
        <tr data-word-id="${word.id}">
          <td class="german-cell"><strong>${escapeHtml(word.german)}</strong><span>${escapeHtml(wordLocationText(word))} · ${escapeHtml(word.collocation || "")}</span></td>
          <td class="meaning-cell"><strong>${escapeHtml(word.english)}</strong><span class="urdu-inline" dir="rtl">${escapeHtml(word.urdu)}</span></td>
          <td class="grammar-cell"><strong>${escapeHtml(grammar.slice(0, 2).join(" · "))}</strong><span>${escapeHtml(grammar.slice(2).join(" · "))}</span></td>
          <td><button class="status-button" type="button" data-action="cycle-status" data-status="${displayStatus}" aria-label="${escapeHtml(statusAction)}: ${escapeHtml(word.german)}" title="${escapeHtml(masteryProgressText(word.id))}">${statusLabel(displayStatus)}</button></td>
          <td><div class="table-actions"><button class="table-action-button${record.favorite ? " is-favorite" : ""}" type="button" data-action="favorite" aria-label="Favorit umschalten" title="Favorit">★</button><button class="table-action-button" type="button" data-action="study" aria-label="Diese Karte lernen" title="Als Lernkarte öffnen">→</button></div></td>
        </tr>`;
    }).join("");
  }

  function renderTestView() {
    elements.testSetup.hidden = testState.phase !== "setup";
    elements.testSession.hidden = testState.phase !== "session";
    elements.testResults.hidden = testState.phase !== "results";
    if (testState.phase === "setup") renderTestSetup();
    if (testState.phase === "session") renderTestQuestion();
    if (testState.phase === "results") renderTestResults();
  }

  function renderTestSetup() {
    const hasChapter = state.bookId !== "all" && state.chapter > 0;
    const hasBook = state.bookId !== "all";
    const chapterOption = elements.testScopeSelect.querySelector('option[value="chapter"]');
    const bookOption = elements.testScopeSelect.querySelector('option[value="book"]');
    const book = bookMap.get(state.bookId);
    const chapter = book?.chapters.find((item) => item.number === state.chapter);
    chapterOption.disabled = !hasChapter;
    chapterOption.textContent = chapter?.kind === "extras" ? chapter.title
      : chapter ? `Kapitel ${chapter.number}: ${chapter.title}` : "Aktuelles Kapitel (nicht ausgewählt)";
    bookOption.disabled = !hasBook;
    bookOption.textContent = hasBook ? `Aktuelles Buch: ${book.shortTitle}` : "Aktuelles Buch (nicht ausgewählt)";
    if (testState.config.scope === "chapter" && !hasChapter) testState.config.scope = hasBook ? "book" : "all";
    if (testState.config.scope === "book" && !hasBook) testState.config.scope = "all";

    elements.testStatusSelect.value = testState.config.status;
    elements.testScopeSelect.value = testState.config.scope;
    elements.testLengthSelect.value = testState.config.length;
    elements.testModeSelect.value = testState.config.mode;
    elements.testFeedbackSelect.value = testState.config.feedback;

    const candidates = getTestCandidates(testState.config);
    const requestedLength = testState.config.length === "all" ? candidates.length : Number(testState.config.length);
    const questionCount = Math.min(requestedLength, candidates.length);
    const statusDescriptions = {
      mastered: "erledigten",
      learning: "noch zu übenden",
      both: "erledigten und noch zu übenden",
      verified: "beherrschten",
      due: "zur Wiederholung fälligen",
      all: "ungefilterten",
    };
    if (candidates.length) {
      elements.testAvailability.dataset.state = "ready";
      elements.testAvailability.innerHTML = `<strong>${questionCount} ${questionCount === 1 ? "Frage" : "Fragen"}</strong><span>aus ${candidates.length} ${statusDescriptions[testState.config.status]} Karten verfügbar</span>`;
    } else {
      elements.testAvailability.dataset.state = "empty";
      const emptyHint = testState.config.status === "mastered"
        ? "Markiere zuerst Wörter als erledigt oder ändere die Kartenauswahl."
        : testState.config.status === "due"
          ? "Im gewählten Umfang ist gerade keine Wiederholung fällig."
          : "Ändere Status, Umfang oder Testmodus.";
      elements.testAvailability.innerHTML = `<strong>Keine passenden Karten</strong><span>${emptyHint}</span>`;
    }
    elements.testStartButton.disabled = candidates.length === 0;
    renderTestHistory();
  }

  function readTestConfig() {
    return {
      status: TEST_CARD_SELECTIONS.has(elements.testStatusSelect.value) ? elements.testStatusSelect.value : "mastered",
      scope: ["chapter", "book", "all"].includes(elements.testScopeSelect.value) ? elements.testScopeSelect.value : "all",
      length: ["10", "20", "50", "all"].includes(elements.testLengthSelect.value) ? elements.testLengthSelect.value : "20",
      mode: TEST_MODES.has(elements.testModeSelect.value) ? elements.testModeSelect.value : "mixed",
      feedback: ["immediate", "end"].includes(elements.testFeedbackSelect.value) ? elements.testFeedbackSelect.value : "immediate",
    };
  }

  function updateTestConfig() {
    testState.config = readTestConfig();
    store.tests.preferences = { ...testState.config };
    saveStore();
    renderTestSetup();
  }

  function wordForBook(word, bookId) {
    if (!fokus || bookId !== fokus.book.id || word.bookId === bookId) return word;
    const exampleSource = fokus.sharedExamples[word.id];
    return { ...word, example: exampleSource?.text || "", exampleSource };
  }

  function getTestScopeWords(scope) {
    if (scope === "all" || state.bookId === "all") return dataset.words;
    if (scope === "book" || state.chapter === 0) {
      return dataset.words
        .filter((word) => wordOccursIn(word, state.bookId))
        .sort((left, right) => occurrenceOrder(left, state.bookId) - occurrenceOrder(right, state.bookId))
        .map((word) => wordForBook(word, state.bookId));
    }
    return dataset.words
      .filter((word) => wordOccursIn(word, state.bookId, state.chapter))
      .sort((left, right) => occurrenceOrder(left, state.bookId, state.chapter) - occurrenceOrder(right, state.bookId, state.chapter))
      .map((word) => wordForBook(word, state.bookId));
  }

  function getTestCandidates(config) {
    return getTestScopeWords(config.scope).filter((word) => {
      const status = getDisplayStatus(word.id);
      const statusMatches = config.status === "all"
        || config.status === "due" && isMasteryReviewDue(word.id)
        || config.status === "both" && (status === "mastered" || status === "learning")
        || config.status === status;
      if (!statusMatches) return false;
      if (config.mode === "grammar") return getGrammarTestFields(word).length > 0;
      if (config.mode === "verbforms") return hasCompleteVerbForms(word);
      if (config.mode === "sentence") return Boolean(buildSentenceCloze(word));
      if (config.mode === "listening") return word.hasRecording !== false;
      if (config.mode === "mixed") return assessmentRequirements(word).length > 0;
      return meaningCanBeTested(word);
    });
  }

  function getTestScopeLabel(scope) {
    if (scope === "all" || state.bookId === "all") return "Alle Bücher";
    const book = bookMap.get(state.bookId);
    if (scope === "book" || state.chapter === 0) return book?.shortTitle || "Aktuelles Buch";
    return `${book?.shortTitle || "Buch"} · ${chapterLabel(book, state.chapter)}`;
  }

  function startTest(customWords = null, customScopeLabel = "") {
    clearTestAutoAdvance();
    const config = customWords ? { ...testState.config, length: "all" } : readTestConfig();
    const candidates = customWords
      ? customWords.map((word) => config.scope === "all" ? word : wordForBook(word, state.bookId))
      : getTestCandidates(config);
    if (!candidates.length) {
      showToast("Für diese Auswahl sind keine Testkarten verfügbar.");
      return;
    }
    if (!customWords) {
      testState.config = config;
      store.tests.preferences = { ...config };
    }
    const requestedLength = config.length === "all" ? candidates.length : Number(config.length);
    const selectedWords = shuffleArray([...candidates]).slice(0, Math.min(requestedLength, candidates.length));
    const distractorPool = getTestScopeWords(config.scope);
    testState.questions = selectedWords.map((word, index) => buildTestQuestion(word, config.mode, index, distractorPool));
    testState.currentIndex = 0;
    testState.results = [];
    testState.scopeLabel = customScopeLabel || getTestScopeLabel(config.scope);
    testState.mistakesMoved = false;
    testState.summary = null;
    testState.phase = "session";
    saveStore();
    renderTestView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function buildTestQuestion(word, selectedMode, index, distractorPool) {
    const adaptiveTarget = selectedMode === "mixed" ? getAdaptiveAssessmentTarget(word, index) : null;
    let mode = adaptiveTarget?.mode || selectedMode;
    if (mode === "grammar" && getGrammarTestFields(word).length === 0) mode = index % 2 ? "write" : "choice";
    if (mode === "verbforms" && !hasCompleteVerbForms(word)) mode = buildSentenceCloze(word) ? "sentence" : "write";
    if (mode === "sentence" && !buildSentenceCloze(word)) mode = hasCompleteVerbForms(word) ? "verbforms" : "write";

    if (mode === "choice") {
      return {
        word,
        mode,
        prompt: "Welche Bedeutung passt zu diesem Wort?",
        cue: word.german,
        urdu: "",
        answerType: "choice",
        answers: meaningAnswerVariants(word.english),
        correctAnswer: word.english,
        options: buildMeaningOptions(word, distractorPool),
        evidenceKey: "meaning",
      };
    }
    if (mode === "listening") {
      return {
        word,
        mode,
        prompt: "Welches deutsche Wort hörst du?",
        cue: "Höre genau zu und schreibe das Wort.",
        urdu: "",
        answerType: "text",
        answerLabel: "Gehörtes Wort",
        placeholder: "Deutsches Wort eingeben …",
        answers: germanAnswerVariants(word.german),
        correctAnswer: word.german,
        evidenceKey: "listening",
      };
    }
    if (mode === "grammar") return buildGrammarQuestion(word, index, adaptiveTarget?.key);
    if (mode === "verbforms") return buildVerbFormQuestion(word, index, distractorPool, adaptiveTarget?.key);
    if (mode === "sentence") return buildSentenceQuestion(word, distractorPool, adaptiveTarget?.key);
    return {
      word,
      mode: "write",
      prompt: "Welches deutsche Wort passt?",
      cue: word.english,
      urdu: word.urdu,
      answerType: "choice",
      answers: germanAnswerVariants(word.german),
      correctAnswer: word.german,
      options: buildGermanOptions(word, distractorPool),
      evidenceKey: "german",
    };
  }

  function getAdaptiveAssessmentTarget(word, index) {
    const mastery = getMastery(word.id);
    const requirements = assessmentRequirements(word);
    const missing = missingAssessmentRequirements(mastery, word);
    const eligibleMissing = missing.filter((item) => item.key !== "sentenceWrite" || mastery.evidence.sentenceChoice === true);
    const candidates = eligibleMissing.length ? eligibleMissing : missing.length ? missing : requirements;
    const requirement = candidates[index % candidates.length];
    const grammarKeys = new Set(["article", "plural", "preposition", "case", "auxiliary"]);
    const mode = requirement.key === "meaning"
      ? "choice"
      : requirement.key === "german"
        ? "write"
        : requirement.key === "listening"
          ? "listening"
          : grammarKeys.has(requirement.key)
            ? "grammar"
            : ["preterite", "perfect"].includes(requirement.key)
              ? "verbforms"
              : "sentence";
    return { ...requirement, mode };
  }

  function getGrammarTestFields(word) {
    const nounGrammar = hasNounGrammar(word);
    return [
      nounGrammar && word.article ? { key: "article", label: "Artikel", value: word.article } : null,
      nounGrammar && word.plural ? { key: "plural", label: "Plural", value: word.plural === "—" ? "kein Plural" : word.plural } : null,
      word.preposition ? { key: "preposition", label: "Präposition / Form", value: word.preposition } : null,
      word.case ? { key: "case", label: "Kasus", value: word.case } : null,
      word.auxiliary ? { key: "auxiliary", label: "Hilfsverb", value: word.auxiliary } : null,
    ].filter(Boolean);
  }

  function buildGrammarQuestion(word, index, preferredKey = "") {
    const fields = getGrammarTestFields(word);
    const mastery = getMastery(word.id);
    const preferred = fields.find((item) => item.key === preferredKey);
    const missingFields = fields.filter((item) => mastery.evidence[item.key] !== true);
    const field = preferred || missingFields[index % Math.max(1, missingFields.length)] || fields[index % fields.length];
    const bareGerman = word.german.replace(/^(der|die|das)\s+/i, "");
    const prompts = {
      article: `Welcher Artikel gehört zu „${bareGerman}“?`,
      plural: word.plural === "—" ? `Hat „${word.german}“ eine Pluralform?` : `Wie lautet der Plural von „${word.german}“?`,
      preposition: "Welche Präposition oder feste deutsche Form gehört zu dieser Bedeutung?",
      case: `Welcher Kasus gehört zu „${word.german}“?`,
      auxiliary: `Wird das Perfekt von „${word.german}“ mit „haben“ oder „sein“ gebildet?`,
    };
    return {
      word,
      mode: "grammar",
      prompt: prompts[field.key],
      cue: word.english,
      urdu: word.urdu,
      answerType: "text",
      answerLabel: field.label,
      placeholder: `${field.label} eingeben …`,
      answers: field.key === "plural" && word.plural === "—"
        ? ["kein Plural", "ohne Plural", "keine Pluralform", "—", "-"]
        : grammarAnswerVariants(field.value),
      correctAnswer: field.value,
      grammarField: field.label,
      evidenceKey: field.key,
    };
  }

  function hasCompleteVerbForms(word) {
    return Boolean(word.preterite && word.perfect);
  }

  function buildVerbFormQuestion(word, index, distractorPool, preferredKey = "") {
    const fields = [
      { key: "preterite", label: "Präteritum", value: word.preterite },
      { key: "perfect", label: "Perfekt", value: word.perfect },
    ];
    const mastery = getMastery(word.id);
    const preferred = fields.find((item) => item.key === preferredKey);
    const missingFields = fields.filter((item) => mastery.evidence[item.key] !== true);
    const field = preferred || missingFields[index % Math.max(1, missingFields.length)] || fields[index % fields.length];
    return {
      word,
      mode: "verbforms",
      prompt: `Welche ${field.label}-Form gehört zu diesem Wort?`,
      cue: word.german,
      urdu: "",
      answerType: "choice",
      answers: grammarAnswerVariants(field.value),
      correctAnswer: field.value,
      options: buildFieldOptions(word, distractorPool, field.key),
      grammarField: field.label,
      evidenceKey: field.key,
    };
  }

  function buildFieldOptions(word, pool, fieldKey) {
    const tiers = [
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word) && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word)),
      dataset.words.filter((item) => item.id !== word.id),
    ];
    const options = [word[fieldKey]];
    for (const tier of tiers) {
      for (const candidate of shuffleArray([...tier])) {
        const value = String(candidate[fieldKey] || "").trim();
        if (!value || options.some((option) => normalizeTestAnswer(option) === normalizeTestAnswer(value))) continue;
        options.push(value);
        if (options.length === 4) return shuffleArray(options);
      }
    }
    return shuffleArray(options);
  }

  function clozeComparable(value) {
    return normalizeTestAnswer(value).replace(/[^a-z0-9]/g, "");
  }

  function clozeStem(value) {
    let token = clozeComparable(value);
    if (token.length > 7 && token.startsWith("ge")) token = token.slice(2);
    for (const ending of ["est", "ern", "eln", "em", "er", "es", "en", "te", "e", "n", "s", "t"]) {
      if (token.length - ending.length >= 4 && token.endsWith(ending)) {
        token = token.slice(0, -ending.length);
        break;
      }
    }
    return token;
  }

  function clozeCandidateTokens(word) {
    const sources = [word.german, word.plural, word.preterite, word.participle, word.perfect];
    const candidates = [];
    for (const [sourceIndex, source] of sources.entries()) {
      for (const match of String(source || "").matchAll(/[\p{L}]+(?:-[\p{L}]+)*/gu)) {
        const normalized = normalizeTestAnswer(match[0]);
        if (normalized.length < 3 || CLOZE_STOP_WORDS.has(normalized)) continue;
        candidates.push({ text: match[0], normalized, stem: clozeStem(match[0]), priority: sourceIndex });
        if (sourceIndex === 0) {
          const separablePrefixes = ["zurueck", "zusammen", "weiter", "auf", "aus", "ein", "fest", "fort", "nach", "vor", "weg", "ab", "an", "bei", "her", "hin", "los", "mit", "zu"];
          const prefix = separablePrefixes.find((item) => normalized.startsWith(item) && normalized.length - item.length >= 4);
          if (prefix) {
            const core = normalized.slice(prefix.length);
            candidates.push({ text: core, normalized: core, stem: clozeStem(core), priority: sourceIndex + 1 });
          }
        }
      }
    }
    return candidates;
  }

  function buildSentenceCloze(word) {
    const cacheKey = `${word.id}:${word.example || ""}`;
    if (sentenceClozeCache.has(cacheKey)) return sentenceClozeCache.get(cacheKey);
    const cloze = calculateSentenceCloze(word);
    sentenceClozeCache.set(cacheKey, cloze);
    return cloze;
  }

  function calculateSentenceCloze(word) {
    const sentence = String(word.example || "").trim();
    if (!sentence) return null;
    if (word.exampleSource) {
      const { answer } = word.exampleSource;
      const start = sentence.indexOf(answer);
      if (start < 0) return null;
      return { sentence: sentence.slice(0, start) + "_____" + sentence.slice(start + answer.length), answer };
    }
    if (/\bA und O\b/i.test(String(word.german || ""))) {
      const fixedPhrase = /\bA und O\b/i.exec(sentence);
      if (fixedPhrase) {
        return {
          sentence: `${sentence.slice(0, fixedPhrase.index)}_____${sentence.slice(fixedPhrase.index + fixedPhrase[0].length)}`,
          answer: fixedPhrase[0],
        };
      }
    }
    const candidates = clozeCandidateTokens(word);
    if (!candidates.length) return null;
    let best = null;
    for (const match of sentence.matchAll(/[\p{L}]+(?:-[\p{L}]+)*/gu)) {
      const normalized = normalizeTestAnswer(match[0]);
      if (CLOZE_STOP_WORDS.has(normalized)) continue;
      const stem = clozeStem(match[0]);
      for (const candidate of candidates) {
        const exact = normalized === candidate.normalized;
        const compound = normalized.length >= 4 && candidate.normalized.length >= 4
          && (normalized.includes(candidate.normalized) || candidate.normalized.includes(normalized));
        const sameStem = stem.length >= 4 && candidate.stem.length >= 4
          && (stem.startsWith(candidate.stem) || candidate.stem.startsWith(stem));
        const inflected = stem.length >= 4 && candidate.stem.length >= 4
          && Math.abs(stem.length - candidate.stem.length) <= 2
          && levenshteinDistance(stem, candidate.stem) <= 2;
        const related = compound || sameStem || inflected;
        if (!exact && !related) continue;
        const score = (exact ? 1000 : compound ? 750 : sameStem ? 500 : 300) - candidate.priority * 25 + Math.min(normalized.length, 40);
        if (!best || score > best.score) best = { index: match.index, answer: match[0], score };
      }
    }
    if (!best && word.plural) {
      const occupation = /\bBeschäftigten\b/iu.exec(sentence);
      if (occupation) best = { index: occupation.index, answer: word.plural, sourceLength: occupation[0].length, score: 100 };
    }
    if (!best) return null;
    const gap = "_____";
    return {
      sentence: `${sentence.slice(0, best.index)}${gap}${sentence.slice(best.index + (best.sourceLength || best.answer.length))}`,
      answer: best.answer,
    };
  }

  function buildSentenceOptions(word, pool, correctAnswer) {
    const tiers = [
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word) && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word)),
      dataset.words.filter((item) => item.id !== word.id),
    ];
    const options = [correctAnswer];
    for (const tier of tiers) {
      for (const candidate of shuffleArray([...tier])) {
        const value = buildSentenceCloze(candidate)?.answer;
        if (!value || options.some((option) => normalizeTestAnswer(option) === normalizeTestAnswer(value))) continue;
        options.push(value);
        if (options.length === 4) return shuffleArray(options);
      }
    }
    return shuffleArray(options);
  }

  function buildSentenceQuestion(word, distractorPool, preferredKey = "") {
    const cloze = buildSentenceCloze(word);
    const mastery = getMastery(word.id);
    const useWritingStage = preferredKey === "sentenceWrite"
      || preferredKey !== "sentenceChoice" && mastery.evidence.sentenceChoice === true;
    return {
      word,
      mode: "sentence",
      prompt: useWritingStage
        ? "Ergänze das fehlende deutsche Wort im Beispielsatz."
        : "Welches deutsche Wort ergänzt den Beispielsatz?",
      cue: cloze.sentence,
      urdu: "",
      answerType: useWritingStage ? "text" : "choice",
      answerLabel: "Fehlendes Wort",
      placeholder: "Fehlendes Wort eingeben …",
      answers: [cloze.answer],
      correctAnswer: cloze.answer,
      options: useWritingStage ? [] : buildSentenceOptions(word, distractorPool, cloze.answer),
      sentenceStage: useWritingStage ? "write" : "choice",
      evidenceKey: useWritingStage ? "sentenceWrite" : "sentenceChoice",
    };
  }

  function buildMeaningOptions(word, pool) {
    const tiers = [
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word) && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word)),
      dataset.words.filter((item) => item.id !== word.id),
    ];
    const options = [word.english];
    for (const tier of tiers) {
      for (const candidate of shuffleArray([...tier])) {
        if (!meaningCanBeTested(candidate) || options.includes(candidate.english)) continue;
        options.push(candidate.english);
        if (options.length === 4) return shuffleArray(options);
      }
    }
    return shuffleArray(options);
  }

  function buildGermanOptions(word, pool) {
    const tiers = [
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word) && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && item.wordType === word.wordType),
      pool.filter((item) => item.id !== word.id && sharesOccurrenceChapter(item, word)),
      dataset.words.filter((item) => item.id !== word.id),
    ];
    const options = [word.german];
    for (const tier of tiers) {
      for (const candidate of shuffleArray([...tier])) {
        if (!candidate.german || options.includes(candidate.german)) continue;
        options.push(candidate.german);
        if (options.length === 4) return shuffleArray(options);
      }
    }
    return shuffleArray(options);
  }

  function germanAnswerVariants(value) {
    const text = String(value || "").trim();
    const variants = [text];
    if (/\s\/\s/.test(text)) variants.push(...text.split(/\s+\/\s+/));
    return [...new Set(variants.filter(Boolean))];
  }

  function meaningAnswerVariants(value) {
    const text = String(value || "").trim();
    return [...new Set([text, ...text.split(/\s*;\s*|\s*\/\s*/)].filter(Boolean))];
  }

  function grammarAnswerVariants(value) {
    const text = String(value || "").trim();
    return [...new Set([text, ...text.split(/\s*\/\s*/)].filter(Boolean))];
  }

  function renderTestQuestion() {
    const question = testState.questions[testState.currentIndex];
    if (!question) {
      finishTest();
      return;
    }
    stopPronunciation();
    const result = testState.results[testState.currentIndex] || null;
    const answered = Boolean(result);
    const correctSoFar = testState.results.filter((item) => item.quality === "correct").length;
    elements.testQuestionPosition.textContent = `Frage ${testState.currentIndex + 1} von ${testState.questions.length}`;
    elements.testRunningScore.textContent = `${correctSoFar} richtig`;
    elements.testProgressBar.style.width = `${((testState.currentIndex + (answered ? 1 : 0)) / testState.questions.length) * 100}%`;
    elements.testQuestionType.textContent = TEST_MODE_LABELS[question.mode];
    elements.testQuestionLevel.textContent = question.word.cefr || "";
    elements.testQuestionLevel.hidden = !question.word.cefr;
    elements.testQuestionPrompt.textContent = question.prompt;
    elements.testQuestionCue.textContent = question.cue;
    elements.testQuestionUrdu.textContent = question.urdu || "";
    elements.testQuestionUrdu.hidden = !question.urdu;
    elements.testAudioButton.hidden = question.mode !== "listening";
    elements.testAudioButton.disabled = answered;

    const isChoice = question.answerType === "choice";
    elements.testChoiceList.hidden = !isChoice;
    elements.testAnswerField.hidden = isChoice;
    if (isChoice) {
      elements.testChoiceList.innerHTML = question.options.map((option, optionIndex) => {
        const selected = result?.answer === option;
        const correct = normalizeTestAnswer(option) === normalizeTestAnswer(question.correctAnswer);
        const stateClass = answered ? correct ? " is-correct" : selected ? " is-incorrect" : "" : "";
        return `<label class="test-choice${stateClass}"><input type="radio" name="testChoice" value="${optionIndex}"${selected ? " checked" : ""}${answered ? " disabled" : ""}><span>${String.fromCharCode(65 + optionIndex)}</span><strong>${escapeHtml(option)}</strong></label>`;
      }).join("");
    } else {
      elements.testAnswerLabel.textContent = question.answerLabel;
      elements.testAnswerInput.placeholder = question.placeholder;
      elements.testAnswerInput.value = result?.answer || "";
      elements.testAnswerInput.disabled = answered;
    }

    elements.testFeedback.hidden = !answered || testState.config.feedback !== "immediate";
    if (answered && testState.config.feedback === "immediate") renderTestFeedback(question, result);
    elements.testSubmitButton.textContent = answered
      ? testState.currentIndex === testState.questions.length - 1 ? "Ergebnis anzeigen" : "Nächste Frage"
      : testState.config.feedback === "immediate" ? "Antwort prüfen" : "Antwort speichern";
    elements.testSubmitButton.hidden = isChoice && !answered;
    elements.testQuestionCard.dataset.answered = String(answered);
    elements.testQuestionCard.dataset.mode = question.mode;
    if (!answered && !isChoice) window.setTimeout(() => elements.testAnswerInput.focus({ preventScroll: true }), 0);
  }

  function renderTestFeedback(question, result) {
    const copy = {
      correct: { icon: "✓", title: "Richtig", text: "Die Antwort stimmt genau." },
      almost: { icon: "≈", title: "Fast richtig", text: "Nur eine kleine Schreibabweichung." },
      incorrect: { icon: "×", title: "Nicht richtig", text: "Sieh dir die richtige Lösung noch einmal an." },
    }[result.quality];
    elements.testFeedback.dataset.quality = result.quality;
    elements.testFeedbackIcon.textContent = copy.icon;
    elements.testFeedbackTitle.textContent = copy.title;
    const correctAdvanceText = result.quality === "correct"
      ? testState.currentIndex === testState.questions.length - 1 ? " Ergebnis in 3 Sekunden." : " Nächste Frage in 3 Sekunden."
      : "";
    elements.testFeedbackText.textContent = `${copy.text}${correctAdvanceText}`;
    const showDetails = result.quality !== "correct";
    elements.testFeedbackDetails.hidden = !showDetails;
    if (!showDetails) {
      elements.testFeedbackDetails.innerHTML = "";
      return;
    }
    const grammar = grammarChips(question.word).join("");
    const projectedMastery = buildUpdatedMastery(getMastery(question.word.id), result, question.word, new Date().toISOString());
    const masteryText = result.quality === "incorrect"
      ? `Wissensbereich „${ASSESSMENT_EVIDENCE_LABELS[result.evidenceKey] || "Antwort"}“ wieder offen · die Karte geht zu „Noch üben“.`
      : masteryProgressText(question.word.id, projectedMastery);
    elements.testFeedbackDetails.innerHTML = `
      <div><span>Deine Antwort</span><strong>${escapeHtml(result.answer)}</strong></div>
      <div><span>Richtige Antwort</span><strong>${escapeHtml(question.correctAnswer)}</strong></div>
      <div class="test-feedback-word"><span>${escapeHtml(question.word.german)} · ${escapeHtml(question.word.english)}</span>${grammar ? `<div class="grammar-strip">${grammar}</div>` : ""}</div>
      <div class="test-feedback-mastery"><span>Beherrschungsnachweis</span><strong>${escapeHtml(masteryText)}</strong></div>`;
  }

  function submitTestAnswer() {
    const question = testState.questions[testState.currentIndex];
    if (!question) return;
    const existingResult = testState.results[testState.currentIndex];
    if (existingResult) {
      advanceTest();
      return;
    }
    let answer = "";
    if (question.answerType === "choice") {
      const selected = elements.testChoiceList.querySelector('input[name="testChoice"]:checked');
      if (selected) answer = question.options[Number(selected.value)] || "";
    } else {
      answer = elements.testAnswerInput.value.trim();
    }
    if (!answer) {
      showToast("Bitte gib zuerst eine Antwort ein.");
      return;
    }
    const quality = evaluateTestAnswer(answer, question.answers, question.answerType === "choice");
    testState.results[testState.currentIndex] = {
      wordId: question.word.id,
      mode: question.mode,
      answer,
      correctAnswer: question.correctAnswer,
      quality,
      grammarField: question.grammarField || "",
      sentenceStage: question.sentenceStage || "",
      evidenceKey: question.evidenceKey || "",
    };
    if (testState.config.feedback === "end") {
      advanceTest();
    } else {
      renderTestQuestion();
      if (quality === "correct") scheduleTestAutoAdvance();
    }
  }

  function clearTestAutoAdvance() {
    if (!testAutoAdvanceTimer) return;
    window.clearTimeout(testAutoAdvanceTimer);
    testAutoAdvanceTimer = undefined;
  }

  function scheduleTestAutoAdvance() {
    clearTestAutoAdvance();
    const scheduledIndex = testState.currentIndex;
    testAutoAdvanceTimer = window.setTimeout(() => {
      testAutoAdvanceTimer = undefined;
      const result = testState.results[scheduledIndex];
      if (testState.phase !== "session" || testState.currentIndex !== scheduledIndex || result?.quality !== "correct") return;
      advanceTest();
    }, 3000);
  }

  function advanceTest() {
    clearTestAutoAdvance();
    stopPronunciation();
    if (testState.currentIndex >= testState.questions.length - 1) {
      finishTest();
      return;
    }
    testState.currentIndex += 1;
    renderTestQuestion();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function evaluateTestAnswer(answer, expectedAnswers, exactOnly = false) {
    const normalizedAnswer = normalizeTestAnswer(answer);
    const normalizedExpected = expectedAnswers.map(normalizeTestAnswer).filter(Boolean);
    if (normalizedExpected.includes(normalizedAnswer)) return "correct";
    if (exactOnly || !normalizedAnswer) return "incorrect";
    const distance = Math.min(...normalizedExpected.map((expected) => levenshteinDistance(normalizedAnswer, expected)));
    const shortest = Math.min(normalizedAnswer.length, ...normalizedExpected.map((expected) => expected.length));
    const tolerance = shortest <= 5 ? 1 : shortest <= 12 ? 2 : 3;
    return distance <= tolerance ? "almost" : "incorrect";
  }

  function normalizeTestAnswer(value) {
    return String(value || "")
      .trim()
      .toLocaleLowerCase("de-DE")
      .replace(/ä/g, "ae")
      .replace(/ö/g, "oe")
      .replace(/ü/g, "ue")
      .replace(/ß/g, "ss")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[’`]/g, "'")
      .replace(/[^a-z0-9\s'-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function levenshteinDistance(left, right) {
    const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
      let diagonal = previous[0];
      previous[0] = leftIndex;
      for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
        const above = previous[rightIndex];
        previous[rightIndex] = left[leftIndex - 1] === right[rightIndex - 1]
          ? diagonal
          : Math.min(diagonal, above, previous[rightIndex - 1]) + 1;
        diagonal = above;
      }
    }
    return previous[right.length];
  }

  function addDaysToDateKey(dateKey, days) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);
    return localDateKey(date);
  }

  function buildUpdatedMastery(currentMastery, result, word, attemptedAt) {
    const mastery = normalizeMastery(currentMastery);
    const attemptDate = new Date(attemptedAt);
    const today = localDateKey(Number.isNaN(attemptDate.getTime()) ? new Date() : attemptDate);
    mastery.lastAttemptDate = today;
    mastery.recentQualities = [...mastery.recentQualities, result.quality].slice(-2);
    const evidenceKey = ASSESSMENT_EVIDENCE_KEYS.has(result.evidenceKey) ? result.evidenceKey : "";

    if (result.quality === "incorrect") {
      if (evidenceKey) delete mastery.evidence[evidenceKey];
      mastery.articleEvidence = mastery.evidence.article === true;
      mastery.stage = Math.max(0, mastery.stage - 1);
      mastery.nextReviewDate = today;
      mastery.verifiedAt = "";
      return mastery;
    }

    if (result.quality === "almost") {
      if (evidenceKey) delete mastery.evidence[evidenceKey];
      mastery.articleEvidence = mastery.evidence.article === true;
      mastery.verifiedAt = "";
      return mastery;
    }

    if (TEST_MODES.has(result.mode) && result.mode !== "mixed" && !mastery.modes.includes(result.mode)) mastery.modes.push(result.mode);
    if (evidenceKey) mastery.evidence[evidenceKey] = true;
    mastery.articleEvidence = mastery.evidence.article === true;

    const alreadyCountedToday = mastery.correctDays.includes(today);
    const reviewIsDue = mastery.stage === 0 || !mastery.nextReviewDate || today >= mastery.nextReviewDate;
    if (!alreadyCountedToday && reviewIsDue) {
      mastery.stage = Math.min(5, mastery.stage + 1);
      mastery.correctDays.push(today);
      mastery.correctDays = [...new Set(mastery.correctDays)].sort().slice(-20);
      const interval = MASTERY_INTERVAL_DAYS[Math.min(mastery.stage - 1, MASTERY_INTERVAL_DAYS.length - 1)];
      mastery.nextReviewDate = addDaysToDateKey(today, interval);
    }

    if (masteryQualifies(mastery, word)) {
      if (!mastery.verifiedAt) mastery.verifiedAt = attemptedAt;
    } else {
      mastery.verifiedAt = "";
    }
    return mastery;
  }

  function finishTest() {
    clearTestAutoAdvance();
    if (!testState.results.length) {
      testState.phase = "setup";
      renderTestView();
      return;
    }
    const correct = testState.results.filter((result) => result.quality === "correct").length;
    const almost = testState.results.filter((result) => result.quality === "almost").length;
    const incorrect = testState.results.filter((result) => result.quality === "incorrect").length;
    const percent = Math.round(((correct + almost * 0.5) / testState.results.length) * 100);
    testState.summary = { correct, almost, incorrect, percent, count: testState.results.length, newlyVerified: 0, returnedToLearning: 0, lostVerification: 0 };
    const completedAt = new Date().toISOString();
    store.tests.history.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      completedAt,
      scope: testState.scopeLabel,
      mode: testState.config.mode,
      count: testState.results.length,
      correct,
      almost,
      incorrect,
      percent,
    });
    store.tests.history = store.tests.history.slice(0, TEST_HISTORY_LIMIT);
    for (const result of testState.results) {
      const word = wordMap.get(result.wordId);
      if (!word) continue;
      const stats = store.tests.cardStats[result.wordId] || { attempts: 0, correct: 0, almost: 0, incorrect: 0, lastTested: "", mastery: normalizeMastery(null) };
      const wasVerified = isVerifiedMastery(result.wordId);
      const previousStatus = getStatus(result.wordId);
      stats.attempts += 1;
      stats[result.quality] += 1;
      stats.lastTested = completedAt;
      stats.mastery = buildUpdatedMastery(stats.mastery, result, word, completedAt);
      store.tests.cardStats[result.wordId] = stats;

      const nowQualifies = masteryQualifies(stats.mastery, word);
      if (result.quality === "incorrect") {
        store.cards[result.wordId] = { ...getRecord(result.wordId), status: "learning", lastReviewed: completedAt };
        if (previousStatus !== "learning") testState.summary.returnedToLearning += 1;
      } else if (nowQualifies) {
        store.cards[result.wordId] = { ...getRecord(result.wordId), status: "mastered", lastReviewed: completedAt };
        if (!wasVerified) testState.summary.newlyVerified += 1;
      } else if (wasVerified) {
        testState.summary.lostVerification += 1;
      }
    }
    recordActivity();
    testState.phase = "results";
    saveStore();
    rebuildDeck({ preserveCurrent: true });
    renderTestView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderTestResults() {
    const summary = testState.summary;
    if (!summary) {
      testState.phase = "setup";
      renderTestView();
      return;
    }
    const weakResults = testState.results.filter((result) => result.quality !== "correct");
    elements.testResultScore.textContent = `${summary.percent}%`;
    elements.testResultScore.dataset.band = summary.percent >= 80 ? "strong" : summary.percent >= 60 ? "medium" : "weak";
    elements.testResultHeading.textContent = summary.percent >= 80 ? "Starkes Ergebnis!" : summary.percent >= 60 ? "Gute Grundlage" : "Weiter üben lohnt sich";
    elements.testResultSummary.textContent = `${TEST_MODE_LABELS[testState.config.mode]} · ${testState.scopeLabel} · ${summary.count} Fragen`;
    elements.testCorrectCount.textContent = String(summary.correct);
    elements.testAlmostCount.textContent = String(summary.almost);
    elements.testIncorrectCount.textContent = String(summary.incorrect);
    const masteryMessages = [];
    if (summary.newlyVerified) masteryMessages.push(`${summary.newlyVerified} ${summary.newlyVerified === 1 ? "Wort ist jetzt" : "Wörter sind jetzt"} beherrscht`);
    if (summary.returnedToLearning) masteryMessages.push(`${summary.returnedToLearning} ${summary.returnedToLearning === 1 ? "Wort wurde" : "Wörter wurden"} automatisch zu „Noch üben“ verschoben`);
    if (summary.lostVerification) masteryMessages.push(`${summary.lostVerification} ${summary.lostVerification === 1 ? "Wort braucht" : "Wörter brauchen"} wieder exakte Bestätigung`);
    elements.testMasterySummary.textContent = masteryMessages.length ? masteryMessages.join(" · ") : "Der Beherrschungsnachweis wurde mit diesem Test aktualisiert.";
    elements.testRetestButton.disabled = weakResults.length === 0;
    const movableIds = [...new Set(weakResults.map((result) => result.wordId))].filter((id) => getStatus(id) !== "learning");
    elements.testMoveMistakesButton.disabled = movableIds.length === 0 || testState.mistakesMoved;
    elements.testMoveMistakesButton.textContent = testState.mistakesMoved ? "Zu „Noch üben“ hinzugefügt" : `Unsichere zu „Noch üben“ (${movableIds.length})`;
    if (!weakResults.length) {
      elements.testMistakesList.innerHTML = '<div class="test-perfect-result"><span aria-hidden="true">✓</span><strong>Keine Fehler</strong><p>Alle Antworten waren richtig.</p></div>';
      return;
    }
    elements.testMistakesList.innerHTML = weakResults.map((result) => {
      const word = dataset.words.find((item) => item.id === result.wordId);
      return `<article class="test-mistake" data-quality="${result.quality}">
        <div><span>${result.quality === "almost" ? "Fast richtig" : "Falsch"}</span><strong>${escapeHtml(word?.german || result.correctAnswer)}</strong><small>${escapeHtml(word?.english || "")}</small></div>
        <div><span>Deine Antwort</span><strong>${escapeHtml(result.answer)}</strong><span>Richtig: ${escapeHtml(result.correctAnswer)}</span></div>
      </article>`;
    }).join("");
  }

  function renderTestHistory() {
    const history = store.tests.history;
    if (!history.length) {
      elements.testBestScore.textContent = "Noch kein Ergebnis";
      elements.testHistoryList.innerHTML = '<p class="test-history-empty">Dein erster abgeschlossener Test erscheint hier.</p>';
      return;
    }
    const best = Math.max(...history.map((entry) => entry.percent));
    elements.testBestScore.textContent = `Bestwert ${best}%`;
    elements.testHistoryList.innerHTML = history.slice(0, 6).map((entry) => `
      <article class="test-history-entry">
        <div><strong>${entry.percent}%</strong><span>${entry.correct} richtig · ${entry.almost} fast · ${entry.incorrect} falsch</span></div>
        <div><strong>${escapeHtml(TEST_MODE_LABELS[entry.mode] || "Test")}</strong><span>${escapeHtml(entry.scope)} · ${formatTestDate(entry.completedAt)}</span></div>
      </article>`).join("");
  }

  function formatTestDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Datum unbekannt";
    return new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }).format(date);
  }

  function retestMistakes() {
    const ids = [...new Set(testState.results.filter((result) => result.quality !== "correct").map((result) => result.wordId))];
    const words = ids.map((id) => dataset.words.find((word) => word.id === id)).filter(Boolean);
    if (!words.length) return;
    startTest(words, "Fehler aus dem letzten Test");
  }

  function moveTestMistakesToLearning() {
    const ids = [...new Set(testState.results.filter((result) => result.quality !== "correct").map((result) => result.wordId))].filter((id) => getStatus(id) !== "learning");
    if (!ids.length || testState.mistakesMoved) return;
    const reviewedAt = new Date().toISOString();
    for (const id of ids) {
      store.cards[id] = { ...getRecord(id), status: "learning", lastReviewed: reviewedAt };
      clearMasteryProgress(id);
    }
    testState.mistakesMoved = true;
    recordActivity();
    saveStore();
    rebuildDeck({ preserveCurrent: true });
    renderTestResults();
    showToast(`${ids.length} ${ids.length === 1 ? "Karte wurde" : "Karten wurden"} zu „Noch üben“ hinzugefügt.`);
  }

  function chooseNewTest() {
    clearTestAutoAdvance();
    stopPronunciation();
    testState.phase = "setup";
    testState.questions = [];
    testState.results = [];
    testState.summary = null;
    renderTestView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelTest() {
    if (testState.results.length && !window.confirm("Diesen Test wirklich beenden? Das unvollständige Ergebnis wird nicht gespeichert.")) return;
    chooseNewTest();
  }

  function normalizeSearch(value) {
    return String(value || "").trim().toLocaleLowerCase("de-DE").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function cycleListStatus(wordId) {
    const current = getStatus(wordId);
    const record = { ...getRecord(wordId) };
    record.status = current === "mastered" ? "learning" : "mastered";
    record.lastReviewed = new Date().toISOString();
    if (record.status === "learning") clearMasteryProgress(wordId);
    if (Object.keys(record).length) store.cards[wordId] = record;
    else delete store.cards[wordId];
    recordActivity();
    saveStore();
    rebuildDeck({ preserveCurrent: true });
  }

  function toggleListFavorite(wordId) {
    const record = { ...getRecord(wordId) };
    record.favorite = record.favorite !== true;
    if (!record.favorite) delete record.favorite;
    if (Object.keys(record).length) store.cards[wordId] = record;
    else delete store.cards[wordId];
    saveStore();
    renderList();
  }

  function openWordFromList(wordId) {
    const word = dataset.words.find((item) => item.id === wordId);
    if (!word) return;
    const occurrence = occurrenceFor(word);
    state.bookId = occurrence.bookId;
    state.chapter = occurrence.chapter;
    state.statusFilter = isVerifiedMastery(word.id) ? "verified" : getStatus(word.id) === "mastered" ? "mastered" : "open";
    state.shuffled = false;
    state.deck = getScopeWords().filter((item) => matchesStudyFilter(item, state.statusFilter));
    state.currentIndex = state.deck.findIndex((item) => item.id === wordId);
    state.flipped = false;
    renderShell();
    renderStudy();
    setView("cards");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetProgress() {
    const scope = getScopeWords();
    const book = bookMap.get(state.bookId);
    const label = state.bookId === "all" ? "alle Bücher" : state.chapter === 0 ? `alle Kapitel in ${book.shortTitle}` : `${book.shortTitle}, ${chapterLabel(book, state.chapter)}`;
    if (!window.confirm(`Lernstatus für ${label} zurücksetzen? Favoriten bleiben erhalten.`)) return;
    for (const word of scope) {
      const favorite = getRecord(word.id).favorite === true;
      if (favorite) store.cards[word.id] = { favorite: true };
      else delete store.cards[word.id];
      clearMasteryProgress(word.id);
    }
    saveStore();
    rebuildDeck();
    showToast("Lernstatus wurde zurückgesetzt.");
  }

  function exportProgress() {
    const file = {
      app: "Aspekte Beruf Lernkarten",
      version: 4,
      exportedAt: new Date().toISOString(),
      vocabularyCount: dataset.meta.total,
      payload: store,
    };
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `aspekte-beruf-fortschritt-${localDateKey(new Date())}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Fortschritt wurde heruntergeladen.");
  }

  async function importProgress(file) {
    try {
      const parsed = JSON.parse(await file.text());
      store = sanitizeImportedStore(parsed);
      state.bookId = store.prefs.bookId;
      state.chapter = store.prefs.chapter;
      state.direction = store.prefs.direction === "meaning" ? "meaning" : "german";
      state.statusFilter = normalizeStudyFilter(store.prefs.statusFilter);
      state.view = ["cards", "list", "test"].includes(store.prefs.view) ? store.prefs.view : "cards";
      testState.config = { ...store.tests.preferences };
      testState.phase = "setup";
      state.shuffled = false;
      applyTheme();
      setView(state.view, false);
      rebuildDeck();
      showToast("Fortschritt wurde erfolgreich geladen.");
    } catch (error) {
      showToast("Diese Datei enthält keinen gültigen Lernfortschritt.");
    } finally {
      elements.progressFileInput.value = "";
    }
  }

  function applyTheme() {
    const mode = ["dark", "light"].includes(store.prefs.theme) ? store.prefs.theme : "system";
    const theme = mode === "system" ? systemThemeMedia?.matches ? "dark" : "light" : mode;
    elements.root.dataset.theme = theme;
    elements.root.dataset.themeMode = mode;
    const displayName = mode === "system" ? `System (${theme === "dark" ? "dunkel" : "farbig"})` : theme === "dark" ? "Dunkel" : "Farbig";
    elements.themeButton.setAttribute("aria-label", `Farbschema: ${displayName}`);
    elements.themeButton.title = `Farbschema: ${displayName}`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#102c38" : "#173c4d");
  }

  function toggleTheme() {
    store.prefs.theme = store.prefs.theme === "system" ? elements.root.dataset.theme === "dark" ? "light" : "dark" : "system";
    applyTheme();
    saveStore();
  }

  function initializeThemeSync() {
    const handleSystemThemeChange = () => {
      if (store.prefs.theme === "system") applyTheme();
    };
    if (typeof systemThemeMedia?.addEventListener === "function") systemThemeMedia.addEventListener("change", handleSystemThemeChange);
    else if (typeof systemThemeMedia?.addListener === "function") systemThemeMedia.addListener(handleSystemThemeChange);
  }

  function isStandaloneApp() {
    return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }

  function isIosDevice() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  }

  function initializePwa() {
    const installed = () => isStandaloneApp() || installedInThisTab;
    elements.installButton.hidden = installed() || !(window.isSecureContext || isIosDevice());
    if (typeof document.getElementById("installGuideDialog")?.showModal === "function") {
      installGuide = window.createInstallGuide?.({
        isInstalled: installed,
        canPrompt: () => Boolean(deferredInstallPrompt),
        promptInstall: installApp,
        onLanguageChange: (language) => {
          meaningLanguage = language;
          renderStudy();
        },
      });
      installGuide?.firstVisit();
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      if (!installed()) elements.installButton.hidden = false;
      installGuide?.refresh();
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      installedInThisTab = true;
      elements.installButton.hidden = true;
      installGuide?.refresh();
      showToast("Die App wurde erfolgreich installiert.");
    });

    if ("serviceWorker" in navigator && window.isSecureContext) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("./service-worker.js").catch(() => {
          showToast("Offline-Nutzung konnte nicht aktiviert werden.");
        });
      });
    }
  }

  async function installApp() {
    const prompt = deferredInstallPrompt;
    if (!prompt) return;
    deferredInstallPrompt = null;
    try {
      await prompt.prompt();
    } catch {
      showToast("Die direkte Installation ist nicht verfügbar. Nutze das Browsermenü.");
    } finally {
      installGuide?.refresh();
    }
  }

  function initializeNavigationTip() {
    const dialog = document.getElementById("navigationTipDialog");
    if (typeof dialog?.showModal !== "function") return;
    try {
      if (localStorage.getItem(NAVIGATION_TIP_KEY) === "seen") return;
    } catch { /* The guide still works without persistent storage. */ }

    function showTip() {
      const copy = window.getNavigationTipCopy?.(meaningLanguage);
      if (copy) {
        const [intro, language, book, done] = copy.text;
        const panel = document.createElement("section");
        panel.className = "install-guide__panel";
        panel.lang = meaningLanguage;
        panel.dir = copy.dir;
        const title = document.createElement("h3");
        title.textContent = copy.name;
        const description = document.createElement("p");
        description.textContent = intro;
        const list = document.createElement("ul");
        for (const step of [language, book]) {
          const item = document.createElement("li");
          item.textContent = step;
          list.append(item);
        }
        panel.append(title, description, list);
        document.getElementById("navigationTipInstructions").append(panel);
        const label = document.createElement("span");
        label.lang = meaningLanguage;
        label.dir = copy.dir;
        label.textContent = done;
        document.getElementById("navigationTipDone").append(label);
      }
      dialog.showModal();
      try { localStorage.setItem(NAVIGATION_TIP_KEY, "seen"); } catch { /* Once per load in this case. */ }
    }

    const setup = document.getElementById("installGuideDialog");
    if (setup?.open) setup.addEventListener("close", showTip, { once: true });
    else showTip();
  }

  function openInstallGuide() {
    if (installGuide) installGuide.open();
    else if (deferredInstallPrompt) installApp();
    else showToast("Nutze im Browsermenü „App installieren“ oder „Zum Home-Bildschirm“.");
  }

  function openSidebar() {
    elements.sidebar.classList.add("is-open");
    elements.sidebarScrim.hidden = false;
    elements.menuButton.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeSidebar() {
    elements.sidebar.classList.remove("is-open");
    elements.sidebarScrim.hidden = true;
    elements.menuButton.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  function showToast(message) {
    clearTimeout(toastTimer);
    elements.toast.textContent = message;
    elements.toast.classList.add("is-visible");
    toastTimer = setTimeout(() => elements.toast.classList.remove("is-visible"), 2600);
  }

  function handleCardTouchStart(event) {
    const target = event.target;
    if (!window.matchMedia("(max-width: 620px)").matches || event.touches.length !== 1 || (target instanceof Element && target.closest("button"))) {
      swipeStart = null;
      return;
    }
    const touch = event.touches[0];
    swipeStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  }

  function handleCardTouchEnd(event) {
    if (!swipeStart || event.changedTouches.length !== 1) {
      swipeStart = null;
      return;
    }
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - swipeStart.x;
    const deltaY = touch.clientY - swipeStart.y;
    const duration = Date.now() - swipeStart.time;
    swipeStart = null;
    const horizontalSwipe = Math.abs(deltaX) >= 52 && Math.abs(deltaX) > Math.abs(deltaY) * 1.25 && duration < 1000;
    if (!horizontalSwipe) return;
    suppressCardClickUntil = Date.now() + 700;
    animateSwipeToCard(deltaX < 0 ? 1 : -1);
  }

  function handleCardTouchCancel() {
    swipeStart = null;
  }

  function animateSwipeToCard(offset) {
    if (swipeAnimating) return;
    const nextIndex = state.currentIndex + offset;
    const direction = offset > 0 ? "left" : "right";
    if (nextIndex < 0 || nextIndex >= state.deck.length) {
      const limitClass = `is-swipe-limit-${direction}`;
      elements.flashcard.classList.add(limitClass);
      setTimeout(() => elements.flashcard.classList.remove(limitClass), 240);
      return;
    }

    swipeAnimating = true;
    const exitClass = `is-swipe-exit-${direction}`;
    const enterClass = offset > 0 ? "is-swipe-enter-right" : "is-swipe-enter-left";
    elements.flashcard.classList.add(exitClass);
    setTimeout(() => {
      moveCard(offset);
      elements.flashcard.classList.remove(exitClass);
      elements.flashcard.classList.add(enterClass);
      requestAnimationFrame(() => requestAnimationFrame(() => {
        elements.flashcard.classList.remove(enterClass);
        setTimeout(() => {
          swipeAnimating = false;
        }, 220);
      }));
    }, 170);
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      "'": "&#39;",
      '"': "&quot;",
    })[character]);
  }

  function bindEvents() {
    elements.menuButton.addEventListener("click", openSidebar);
    elements.sidebarClose.addEventListener("click", closeSidebar);
    elements.sidebarScrim.addEventListener("click", closeSidebar);
    elements.chapterNav.addEventListener("click", (event) => {
      const button = event.target.closest("[data-book][data-chapter]");
      if (button) setScope(button.dataset.book, button.dataset.chapter);
    });
    elements.allChaptersButton.addEventListener("click", () => setScope("all", 0));
    elements.installButton.addEventListener("click", openInstallGuide);
    document.getElementById("installGuideButton").addEventListener("click", openInstallGuide);
    elements.themeButton.addEventListener("click", toggleTheme);
    elements.helpButton.addEventListener("click", () => {
      renderCardCredits();
      if (typeof elements.helpDialog.showModal === "function") elements.helpDialog.showModal();
      else elements.helpDialog.setAttribute("open", "");
    });
    elements.cardsTab.addEventListener("click", () => setView("cards"));
    elements.listTab.addEventListener("click", () => setView("list"));
    elements.testTab.addEventListener("click", () => setView("test"));
    elements.directionSelect.addEventListener("change", (event) => {
      state.direction = event.target.value === "meaning" ? "meaning" : "german";
      state.flipped = false;
      renderStudyControlsSummary();
      renderStudy();
      saveStore();
    });
    elements.statusFilters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter]");
      if (button) setStatusFilter(button.dataset.filter);
    });
    elements.shuffleButton.addEventListener("click", () => {
      state.shuffled = true;
      shuffleArray(state.deck);
      state.currentIndex = 0;
      state.flipped = false;
      renderStudy();
      showToast("Karten wurden neu gemischt.");
    });
    elements.flashcard.addEventListener("click", (event) => {
      if (Date.now() < suppressCardClickUntil) return;
      if (!event.target.closest("button, a")) flipCard();
    });
    elements.flashcard.addEventListener("touchstart", handleCardTouchStart, { passive: true });
    elements.flashcard.addEventListener("touchend", handleCardTouchEnd, { passive: true });
    elements.flashcard.addEventListener("touchcancel", handleCardTouchCancel, { passive: true });
    elements.flashcard.addEventListener("keydown", (event) => {
      if (event.target.closest("button, a, input, select, textarea")) return;
      if (event.key === "Enter") {
        event.preventDefault();
        flipCard();
      }
    });
    elements.speakButton.addEventListener("click", (event) => {
      event.stopPropagation();
      speakCurrentWord();
    });
    elements.favoriteButton.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleFavorite();
    });
    elements.flipButton.addEventListener("click", flipCard);
    elements.previousButton.addEventListener("click", () => moveCard(-1));
    elements.nextButton.addEventListener("click", () => moveCard(1));
    elements.learningButton.addEventListener("click", () => setCardStatus("learning"));
    elements.masteredButton.addEventListener("click", () => setCardStatus("mastered"));
    elements.clearFilterButton.addEventListener("click", () => setStatusFilter(elements.clearFilterButton.dataset.targetFilter || "open"));
    elements.wordSearch.addEventListener("input", (event) => {
      state.search = event.target.value;
      renderList();
    });
    elements.listStatusSelect.addEventListener("change", (event) => {
      state.listStatus = event.target.value;
      renderList();
    });
    elements.wordTableBody.addEventListener("click", (event) => {
      const action = event.target.closest("[data-action]");
      const row = event.target.closest("[data-word-id]");
      if (!action || !row) return;
      if (action.dataset.action === "cycle-status") cycleListStatus(row.dataset.wordId);
      if (action.dataset.action === "favorite") toggleListFavorite(row.dataset.wordId);
      if (action.dataset.action === "study") openWordFromList(row.dataset.wordId);
    });
    elements.testSetupForm.addEventListener("submit", (event) => {
      event.preventDefault();
      startTest();
    });
    [elements.testStatusSelect, elements.testScopeSelect, elements.testLengthSelect, elements.testModeSelect, elements.testFeedbackSelect].forEach((select) => {
      select.addEventListener("change", updateTestConfig);
    });
    elements.testAudioButton.addEventListener("click", () => {
      const question = testState.questions[testState.currentIndex];
      if (question) playPronunciation(question.word.id, elements.testAudioButton);
    });
    elements.testChoiceList.addEventListener("change", (event) => {
      if (!event.target.closest('input[name="testChoice"]')) return;
      if (testState.results[testState.currentIndex]) return;
      submitTestAnswer();
    });
    elements.testSubmitButton.addEventListener("click", submitTestAnswer);
    elements.testAnswerInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submitTestAnswer();
      }
    });
    elements.testCancelButton.addEventListener("click", cancelTest);
    elements.testRetestButton.addEventListener("click", retestMistakes);
    elements.testMoveMistakesButton.addEventListener("click", moveTestMistakesToLearning);
    elements.testNewButton.addEventListener("click", chooseNewTest);
    elements.resetProgressButton.addEventListener("click", resetProgress);
    elements.exportProgressButton.addEventListener("click", exportProgress);
    elements.importProgressButton.addEventListener("click", () => elements.progressFileInput.click());
    elements.progressFileInput.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (file) importProgress(file);
    });
    window.addEventListener("keydown", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || document.querySelector("dialog[open]")) return;
      if (state.view !== "cards" || !currentWord()) return;
      if (event.code === "Space") {
        event.preventDefault();
        flipCard();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        moveCard(-1);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        moveCard(1);
      } else if (event.key === "1" && state.flipped) {
        event.preventDefault();
        setCardStatus("learning");
      } else if (event.key === "2" && state.flipped) {
        event.preventDefault();
        setCardStatus("mastered");
      } else if (event.key.toLowerCase() === "f") {
        event.preventDefault();
        toggleFavorite();
      } else if (event.key.toLowerCase() === "p") {
        event.preventDefault();
        speakCurrentWord();
      }
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 820) closeSidebar();
    });
  }
})();
