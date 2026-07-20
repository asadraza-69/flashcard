(function () {
  "use strict";

  const dataset = window.BERUF_VOCAB;
  if (!dataset || !Array.isArray(dataset.words) || dataset.words.length === 0) {
    document.body.innerHTML = '<main style="max-width:680px;margin:80px auto;padding:24px;font-family:system-ui"><h1>Die Wortschatzdaten konnten nicht geladen werden.</h1><p>Bitte prüfe, ob <code>data/vocabulary.js</code> neben der App liegt.</p></main>';
    return;
  }

  const STORAGE_KEY = "beruf-b2-flashcards-v1";
  const THEME_MODE_VERSION = 2;
  const VALID_STATUSES = new Set(["learning", "mastered"]);
  const PREFERRED_MALE_GERMAN_VOICES = [
    "markus", "martin", "yannick", "viktor", "christoph", "conrad", "killian",
    "klaus", "hans", "stefan", "ralf", "werner", "bernd", "dieter", "karl",
  ];
  const IOS_MALE_GERMAN_FALLBACK_VOICES = ["reed", "eddy", "rocko", "grandpa"];
  const BLOCKED_SPEECH_VOICES = [
    "sandy", "shelley", "flo", "grandma",
    "albert", "bad news", "bahh", "bells", "boing", "bubbles", "cellos",
    "good news", "jester", "organ", "superstar", "trinoids", "whisper", "wobble", "zarvox",
  ];
  const KNOWN_FEMALE_GERMAN_VOICES = [
    "anna", "petra", "helena", "marlene", "katja", "vicki", "amala", "seraphina",
    "elke", "leni", "lea", "ingrid", "heda", "hedwig", "female", "frau", "weiblich",
  ];
  const wordIds = new Set(dataset.words.map((word) => word.id));
  const books = Array.isArray(dataset.meta.books) ? dataset.meta.books : [];
  const bookMap = new Map(books.map((book) => [book.id, book]));
  const defaultBookId = bookMap.has("beruf-b2") ? "beruf-b2" : books[0]?.id;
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
    scopePercent: document.getElementById("scopePercent"),
    masteredTotal: document.getElementById("masteredTotal"),
    overallProgressBar: document.getElementById("overallProgressBar"),
    coursePercent: document.getElementById("coursePercent"),
    courseNew: document.getElementById("courseNew"),
    courseLearning: document.getElementById("courseLearning"),
    courseCompleted: document.getElementById("courseCompleted"),
    courseStreak: document.getElementById("courseStreak"),
    courseStreakUnit: document.getElementById("courseStreakUnit"),
    overallTotal: document.getElementById("overallTotal"),
    installButton: document.getElementById("installButton"),
    themeButton: document.getElementById("themeButton"),
    helpButton: document.getElementById("helpButton"),
    helpDialog: document.getElementById("helpDialog"),
    cardsTab: document.getElementById("cardsTab"),
    listTab: document.getElementById("listTab"),
    cardsView: document.getElementById("cardsView"),
    listView: document.getElementById("listView"),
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
    frontSecondary: document.getElementById("frontSecondary"),
    backPrimary: document.getElementById("backPrimary"),
    backUrdu: document.getElementById("backUrdu"),
    grammarStrip: document.getElementById("grammarStrip"),
    collocationText: document.getElementById("collocationText"),
    exampleText: document.getElementById("exampleText"),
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
    exportProgressButton: document.getElementById("exportProgressButton"),
    importProgressButton: document.getElementById("importProgressButton"),
    progressFileInput: document.getElementById("progressFileInput"),
    toast: document.getElementById("toast"),
  };

  const defaultStore = {
    cards: {},
    prefs: {
      bookId: defaultBookId,
      chapter: 1,
      direction: "german",
      statusFilter: "open",
      view: "cards",
      theme: "system",
      themeModeVersion: THEME_MODE_VERSION,
    },
    activity: { lastDate: "", streak: 0 },
  };

  let store = loadStore();
  const state = {
    bookId: store.prefs.bookId,
    chapter: store.prefs.chapter,
    direction: store.prefs.direction === "meaning" ? "meaning" : "german",
    statusFilter: normalizeStudyFilter(store.prefs.statusFilter),
    listStatus: "all",
    view: store.prefs.view === "list" ? "list" : "cards",
    search: "",
    deck: [],
    currentIndex: 0,
    flipped: false,
    shuffled: false,
  };

  let toastTimer;
  let germanVoice = null;
  let deferredInstallPrompt = null;
  let swipeStart = null;
  let suppressCardClickUntil = 0;
  let swipeAnimating = false;
  let flipAnimationTimer;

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
    initializeGermanSpeech();
  }

  function normalizePrefs(candidate) {
    const prefs = { ...defaultStore.prefs, ...(candidate || {}) };
    if (prefs.themeModeVersion !== THEME_MODE_VERSION) {
      prefs.theme = "system";
      prefs.themeModeVersion = THEME_MODE_VERSION;
    }
    if (!["system", "light", "dark"].includes(prefs.theme)) prefs.theme = "system";
    if (prefs.bookId !== "all" && !bookMap.has(prefs.bookId)) prefs.bookId = defaultBookId;
    if (prefs.bookId === "all") {
      prefs.chapter = 0;
      return prefs;
    }
    const book = bookMap.get(prefs.bookId);
    if (!Number.isInteger(prefs.chapter) || prefs.chapter < 0 || prefs.chapter > book.chapters.length) prefs.chapter = 1;
    return prefs;
  }

  function loadStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!parsed || typeof parsed !== "object") return structuredClone(defaultStore);
      return {
        cards: parsed.cards && typeof parsed.cards === "object" ? parsed.cards : {},
        prefs: normalizePrefs(parsed.prefs),
        activity: { ...defaultStore.activity, ...(parsed.activity || {}) },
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
    const cards = {};
    for (const [id, record] of Object.entries(importedCards)) {
      if (!wordIds.has(id) || !record || typeof record !== "object") continue;
      const clean = {};
      if (VALID_STATUSES.has(record.status)) clean.status = record.status;
      if (record.favorite === true) clean.favorite = true;
      if (Number.isFinite(Number(record.seen))) clean.seen = Math.max(0, Number(record.seen));
      if (record.lastSeen) clean.lastSeen = String(record.lastSeen);
      if (record.lastReviewed) clean.lastReviewed = String(record.lastReviewed);
      if (Object.keys(clean).length) cards[id] = clean;
    }
    const source = candidate?.payload || candidate;
    return {
      cards,
      prefs: normalizePrefs(source.prefs),
      activity: { ...defaultStore.activity, ...(source.activity || {}) },
    };
  }

  function getRecord(id) {
    return store.cards[id] || {};
  }

  function getStatus(id) {
    return VALID_STATUSES.has(getRecord(id).status) ? getRecord(id).status : "new";
  }

  function statusLabel(status) {
    if (status === "mastered") return "Erledigt";
    if (status === "learning") return "Noch üben";
    return "Neu";
  }

  function normalizeStudyFilter(filter) {
    if (filter === "all") return "open";
    return ["open", "new", "learning", "mastered", "favorite"].includes(filter) ? filter : "open";
  }

  function getScopeWords() {
    if (state.bookId === "all") return dataset.words;
    return dataset.words.filter((word) => word.bookId === state.bookId && (state.chapter === 0 || word.chapter === state.chapter));
  }

  function matchesStatus(word, filter) {
    const record = getRecord(word.id);
    if (filter === "favorite") return record.favorite === true;
    if (filter === "open") return getStatus(word.id) !== "mastered";
    if (filter === "new") return getStatus(word.id) === "new";
    if (filter === "learning") return getStatus(word.id) === "learning";
    if (filter === "mastered") return getStatus(word.id) === "mastered";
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
    const filterLabels = { open: "Offen", new: "Neu", learning: "Üben", mastered: "Erledigt", favorite: "★ Favoriten" };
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
      elements.currentScopeLabel.textContent = `${book.shortTitle} · Kapitel ${chapter.number}`;
      elements.currentScopeTitle.textContent = chapter.title;
      elements.sidebarScopeName.textContent = `${book.shortTitle} · Kapitel ${chapter.number}`;
      return;
    }
    elements.currentScopeLabel.textContent = book?.shortTitle || "Aspekte Beruf";
    elements.currentScopeTitle.textContent = `Alle ${book?.chapters.length || 0} Kapitel`;
    elements.sidebarScopeName.textContent = `${book?.shortTitle || "Buch"} · Alle Kapitel`;
  }

  function renderStats() {
    const totalMastered = dataset.words.filter((word) => getStatus(word.id) === "mastered").length;
    const totalLearning = dataset.words.filter((word) => getStatus(word.id) === "learning").length;
    const totalNew = dataset.words.length - totalMastered - totalLearning;
    const scopeWords = getScopeWords();
    const scopeMastered = scopeWords.filter((word) => getStatus(word.id) === "mastered").length;
    const scopePercent = scopeWords.length ? Math.round((scopeMastered / scopeWords.length) * 100) : 0;
    const totalPercentExact = (totalMastered / dataset.words.length) * 100;
    const totalPercent = totalMastered > 0 && totalPercentExact < 1 ? Number(totalPercentExact.toFixed(1)) : Math.round(totalPercentExact);
    elements.masteredTotal.textContent = String(totalMastered);
    elements.overallProgressBar.style.width = `${totalPercent}%`;
    elements.coursePercent.textContent = `${totalPercent}%`;
    elements.courseNew.textContent = String(totalNew);
    elements.courseLearning.textContent = String(totalLearning);
    elements.courseCompleted.textContent = String(totalMastered);
    elements.overallTotal.textContent = String(dataset.words.length);
    const streak = Number(store.activity.streak) || 0;
    elements.courseStreak.textContent = String(streak);
    elements.courseStreakUnit.textContent = streak === 1 ? "Tag" : "Tage";
    elements.scopeCount.textContent = String(scopeWords.length);
    elements.scopeMastered.textContent = String(scopeMastered);
    elements.scopePercent.textContent = `${scopePercent}%`;
  }

  function renderChapters() {
    elements.chapterNav.innerHTML = books.map((book) => {
      const bookWords = dataset.words.filter((word) => word.bookId === book.id);
      const bookMastered = bookWords.filter((word) => getStatus(word.id) === "mastered").length;
      const bookPercent = book.count ? Math.round((bookMastered / book.count) * 100) : 0;
      const activeBook = state.bookId === book.id;
      const chapters = book.chapters.map((chapter) => {
        const words = bookWords.filter((word) => word.chapter === chapter.number);
        const mastered = words.filter((word) => getStatus(word.id) === "mastered").length;
        const percent = chapter.count ? Math.round((mastered / chapter.count) * 100) : 0;
        const active = activeBook && state.chapter === chapter.number;
        return `
          <button class="chapter-button${active ? " is-active" : ""}" type="button" data-book="${escapeHtml(book.id)}" data-chapter="${chapter.number}" aria-current="${active ? "page" : "false"}">
            <span class="chapter-number">${String(chapter.number).padStart(2, "0")}</span>
            <span class="chapter-copy"><strong>${escapeHtml(chapter.title)}</strong><span>${chapter.count} Karten · ${mastered} erledigt</span></span>
            <span class="chapter-percent">${percent}%</span>
          </button>`;
      }).join("");
      const allActive = activeBook && state.chapter === 0;
      return `
        <details class="book-group"${activeBook ? " open" : ""}>
          <summary class="book-summary">
            <span class="book-summary__copy"><strong>${escapeHtml(book.title)}</strong><span>${book.count} Karten · ${bookMastered} erledigt</span></span>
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

  function renderStudy() {
    const word = currentWord();
    const hasWord = Boolean(word);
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
    elements.deckPosition.textContent = `Karte ${state.currentIndex + 1} von ${state.deck.length}`;
    elements.deckStatus.textContent = statusLabel(status);
    elements.deckProgressBar.style.width = `${((state.currentIndex + 1) / state.deck.length) * 100}%`;
    const book = bookMap.get(word.bookId);
    elements.frontTags.innerHTML = [
      `<span class="meta-tag">${escapeHtml(book?.shortTitle || "Aspekte Beruf")}</span>`,
      `<span class="meta-tag">Kapitel ${word.chapter}</span>`,
      `<span class="meta-tag meta-tag--level">${escapeHtml(word.cefr || "B2")}</span>`,
      `<span class="meta-tag">${escapeHtml(word.wordType || "Wortschatz")}</span>`,
    ].join("");

    if (state.direction === "german") {
      elements.frontDirection.textContent = "Was bedeutet dieses Wort?";
      elements.frontPrimary.textContent = word.german;
      elements.frontSecondary.textContent = "";
      elements.backPrimary.textContent = word.english;
    } else {
      elements.frontDirection.textContent = "Wie heißt das auf Deutsch?";
      elements.frontPrimary.textContent = word.english;
      elements.frontSecondary.textContent = word.urdu;
      elements.backPrimary.textContent = word.german;
    }
    elements.backUrdu.textContent = word.urdu;
    elements.collocationText.textContent = word.collocation || "—";
    elements.exampleText.textContent = word.example || "—";
    elements.grammarStrip.innerHTML = grammarChips(word).join("");
    elements.cardStatusChip.textContent = statusLabel(status);
    elements.cardStatusChip.dataset.status = status;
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
      ["Kasus / Hilfsverb", word.caseAuxiliary],
    ].filter(([, value]) => value);
    return items.map(([label, value]) => `<span class="grammar-chip"><strong>${escapeHtml(label)}:</strong>${escapeHtml(value)}</span>`);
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

  function speakCurrentWord() {
    const word = currentWord();
    if (!word || !("speechSynthesis" in window)) {
      showToast("Vorlesen wird von diesem Browser nicht unterstützt.");
      return;
    }
    selectGermanVoice();
    if (!germanVoice) {
      showToast(isIosDevice() ? "Keine iPhone-kompatible deutsche Männerstimme verfügbar." : "Keine klare deutsche Männerstimme gefunden.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(word.german);
    utterance.lang = germanVoice?.lang || "de-DE";
    if (germanVoice) utterance.voice = germanVoice;
    utterance.rate = 0.9;
    utterance.pitch = 0.96;
    utterance.onstart = () => showToast(germanVoice ? `Deutsche Stimme: ${germanVoice.name}` : "Deutsche Aussprache wird abgespielt.");
    utterance.onerror = () => showToast("Die deutsche Aussprache konnte nicht abgespielt werden.");
    window.speechSynthesis.speak(utterance);
  }

  function initializeGermanSpeech() {
    if (!("speechSynthesis" in window)) {
      elements.speakButton.disabled = true;
      elements.speakButton.title = "Vorlesen wird von diesem Browser nicht unterstützt";
      return;
    }
    selectGermanVoice();
    window.speechSynthesis.addEventListener?.("voiceschanged", selectGermanVoice);
    window.setTimeout(selectGermanVoice, 350);
  }

  function selectGermanVoice() {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const germanVoices = voices.filter((voice) => /^de(?:-|_|$)/i.test(voice.lang || ""));
    germanVoices.sort((left, right) => germanVoiceScore(right) - germanVoiceScore(left));
    germanVoice = germanVoices.find((voice) => germanVoiceScore(voice) >= 0) || null;
    const voiceDescription = germanVoice ? `${germanVoice.name} (${germanVoice.lang})` : "klare deutsche Männerstimme erforderlich";
    elements.speakButton.dataset.voiceLanguage = germanVoice?.lang || "de-DE";
    elements.speakButton.dataset.voiceName = germanVoice?.name || "";
    elements.speakButton.title = `Deutsche Aussprache – ${voiceDescription}`;
    elements.speakButton.setAttribute("aria-label", `Deutsches Wort vorlesen – ${voiceDescription}`);
    return germanVoice;
  }

  function germanVoiceScore(voice) {
    const language = String(voice.lang || "").replace("_", "-").toLowerCase();
    const identity = normalizeVoiceIdentity(`${voice.name || ""} ${voice.voiceURI || ""}`);
    if (BLOCKED_SPEECH_VOICES.some((name) => identity.includes(name))) return -10000;

    const malePreference = PREFERRED_MALE_GERMAN_VOICES.findIndex((name) => identity.includes(name));
    const iosFallbackPreference = IOS_MALE_GERMAN_FALLBACK_VOICES.findIndex((name) => identity.includes(name));
    const hasMaleLabel = /(^|[^a-z])(male|mannlich|mann|masculin)([^a-z]|$)/.test(identity);
    const isKnownFemale = KNOWN_FEMALE_GERMAN_VOICES.some((name) => identity.includes(name));
    if (isKnownFemale && malePreference < 0 && iosFallbackPreference < 0 && !hasMaleLabel) return -5000;

    const qualityName = /premium|enhanced|natural|neural|siri|google|microsoft/.test(identity);
    const maleScore = malePreference >= 0
      ? 1000 - malePreference * 20
      : iosFallbackPreference >= 0
        ? 600 - iosFallbackPreference * 20
        : hasMaleLabel ? 500 : 0;
    return maleScore + (language === "de-de" ? 200 : 100) + (qualityName ? 80 : 0) + (voice.localService ? 20 : 0) + (voice.default ? 5 : 0);
  }

  function normalizeVoiceIdentity(value) {
    return String(value || "").toLocaleLowerCase("de-DE").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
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
    if (!book || !Number.isInteger(parsed) || parsed < 0 || parsed > book.chapters.length) return;
    state.bookId = bookId;
    state.chapter = parsed;
    state.shuffled = false;
    closeSidebar();
    rebuildDeck();
  }

  function setStatusFilter(filter) {
    if (!["open", "new", "learning", "mastered", "favorite"].includes(filter)) return;
    state.statusFilter = filter;
    state.shuffled = false;
    rebuildDeck();
  }

  function setView(view, persist = true) {
    state.view = view === "list" ? "list" : "cards";
    const cardsActive = state.view === "cards";
    elements.cardsView.hidden = !cardsActive;
    elements.listView.hidden = cardsActive;
    elements.cardsTab.classList.toggle("is-active", cardsActive);
    elements.listTab.classList.toggle("is-active", !cardsActive);
    elements.cardsTab.setAttribute("aria-selected", String(cardsActive));
    elements.listTab.setAttribute("aria-selected", String(!cardsActive));
    if (!cardsActive) renderList();
    if (persist) saveStore();
  }

  function renderList() {
    const query = normalizeSearch(state.search);
    const words = getScopeWords().filter((word) => {
      if (!matchesStatus(word, state.listStatus)) return false;
      if (!query) return true;
      const haystack = normalizeSearch([word.german, word.english, word.urdu, word.collocation, word.example, word.wordType, word.cefr].join(" "));
      return haystack.includes(query);
    });
    elements.listCount.textContent = `${words.length} ${words.length === 1 ? "Eintrag" : "Einträge"}`;
    if (!words.length) {
      elements.wordTableBody.innerHTML = '<tr><td colspan="5" style="padding:38px;text-align:center;color:var(--ink-soft)">Keine passenden Wörter gefunden.</td></tr>';
      return;
    }
    elements.wordTableBody.innerHTML = words.map((word) => {
      const status = getStatus(word.id);
      const record = getRecord(word.id);
      const grammar = [word.cefr, word.wordType, word.article ? `Artikel: ${word.article}` : "", word.plural ? `Plural: ${word.plural}` : ""].filter(Boolean);
      const statusAction = status === "mastered" ? "Wieder in den Lernstapel aufnehmen" : "Als erledigt markieren";
      return `
        <tr data-word-id="${word.id}">
          <td class="german-cell"><strong>${escapeHtml(word.german)}</strong><span>${escapeHtml(bookMap.get(word.bookId)?.shortTitle || "Aspekte Beruf")} · Kapitel ${word.chapter} · ${escapeHtml(word.collocation || "")}</span></td>
          <td class="meaning-cell"><strong>${escapeHtml(word.english)}</strong><span class="urdu-inline" dir="rtl">${escapeHtml(word.urdu)}</span></td>
          <td class="grammar-cell"><strong>${escapeHtml(grammar.slice(0, 2).join(" · "))}</strong><span>${escapeHtml(grammar.slice(2).join(" · "))}</span></td>
          <td><button class="status-button" type="button" data-action="cycle-status" data-status="${status}" aria-label="${escapeHtml(statusAction)}: ${escapeHtml(word.german)}" title="${escapeHtml(statusAction)}">${statusLabel(status)}</button></td>
          <td><div class="table-actions"><button class="table-action-button${record.favorite ? " is-favorite" : ""}" type="button" data-action="favorite" aria-label="Favorit umschalten" title="Favorit">★</button><button class="table-action-button" type="button" data-action="study" aria-label="Diese Karte lernen" title="Als Lernkarte öffnen">→</button></div></td>
        </tr>`;
    }).join("");
  }

  function normalizeSearch(value) {
    return String(value || "").trim().toLocaleLowerCase("de-DE").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function cycleListStatus(wordId) {
    const current = getStatus(wordId);
    const record = { ...getRecord(wordId) };
    record.status = current === "mastered" ? "learning" : "mastered";
    record.lastReviewed = new Date().toISOString();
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
    state.bookId = word.bookId;
    state.chapter = word.chapter;
    state.statusFilter = getStatus(word.id) === "mastered" ? "mastered" : "open";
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
    const label = state.bookId === "all" ? "alle Bücher" : state.chapter === 0 ? `alle Kapitel in ${book.shortTitle}` : `${book.shortTitle}, Kapitel ${state.chapter}`;
    if (!window.confirm(`Lernstatus für ${label} zurücksetzen? Favoriten bleiben erhalten.`)) return;
    for (const word of scope) {
      const favorite = getRecord(word.id).favorite === true;
      if (favorite) store.cards[word.id] = { favorite: true };
      else delete store.cards[word.id];
    }
    saveStore();
    rebuildDeck();
    showToast("Lernstatus wurde zurückgesetzt.");
  }

  function exportProgress() {
    const file = {
      app: "Aspekte Beruf Lernkarten",
      version: 2,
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
      state.view = store.prefs.view === "list" ? "list" : "cards";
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
    const canOfferInstallation = window.isSecureContext || isIosDevice();
    elements.installButton.hidden = isStandaloneApp() || !canOfferInstallation;

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      deferredInstallPrompt = event;
      if (!isStandaloneApp()) elements.installButton.hidden = false;
    });

    window.addEventListener("appinstalled", () => {
      deferredInstallPrompt = null;
      elements.installButton.hidden = true;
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
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      elements.installButton.hidden = true;
      if (choice.outcome === "accepted") showToast("Installation wird vorbereitet …");
      return;
    }

    if (isIosDevice()) {
      showToast("In Safari: Teilen → Zum Home-Bildschirm.");
      return;
    }

    showToast("Nutze im Browsermenü „App installieren“ oder „Zum Home-Bildschirm“.");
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
    elements.installButton.addEventListener("click", installApp);
    elements.themeButton.addEventListener("click", toggleTheme);
    elements.helpButton.addEventListener("click", () => {
      if (typeof elements.helpDialog.showModal === "function") elements.helpDialog.showModal();
      else elements.helpDialog.setAttribute("open", "");
    });
    elements.cardsTab.addEventListener("click", () => setView("cards"));
    elements.listTab.addEventListener("click", () => setView("list"));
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
      if (!event.target.closest("button")) flipCard();
    });
    elements.flashcard.addEventListener("touchstart", handleCardTouchStart, { passive: true });
    elements.flashcard.addEventListener("touchend", handleCardTouchEnd, { passive: true });
    elements.flashcard.addEventListener("touchcancel", handleCardTouchCancel, { passive: true });
    elements.flashcard.addEventListener("keydown", (event) => {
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
    elements.resetProgressButton.addEventListener("click", resetProgress);
    elements.exportProgressButton.addEventListener("click", exportProgress);
    elements.importProgressButton.addEventListener("click", () => elements.progressFileInput.click());
    elements.progressFileInput.addEventListener("change", (event) => {
      const file = event.target.files?.[0];
      if (file) importProgress(file);
    });
    window.addEventListener("keydown", (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement || elements.helpDialog.open) return;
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
