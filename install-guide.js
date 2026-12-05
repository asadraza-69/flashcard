(() => {
  "use strict";

  const storageKey = "beruf-install-language";
  const skipped = "skipped";
  const languages = {
    ur: {
      name: "اردو", dir: "rtl", title: "ہوم اسکرین پر شامل کریں", actions: ["زبان بدلیں", "ابھی انسٹال کریں", "سیکھنا شروع کریں"],
      ios: ["اس ایپ کا ویب لنک Safari میں کھولیں۔", "شیئر بٹن دبائیں۔ اگر یہ سامنے نہ ہو تو صفحے کا مینو کھول کر شیئر دبائیں۔", "ہوم اسکرین پر شامل کریں منتخب کریں۔ اگر ویب ایپ کے طور پر کھولنے کا اختیار نظر آئے تو اسے آن کریں۔ پھر شامل کریں دبائیں۔"],
      android: ["اس ایپ کا ویب لنک Chrome میں کھولیں۔", "تین نقطوں والے مینو میں ایپ انسٹال کریں یا انسٹال کریں اور شارٹ کٹ بنائیں منتخب کریں۔ بعض ورژن میں ہوم اسکرین پر شامل کریں لکھا ہوتا ہے۔", "انسٹال یا شامل کریں دبائیں اور اسکرین پر آنے والی ہدایات پر عمل کریں۔"],
      desktop: ["فون کے لیے اوپر iPhone یا Android منتخب کریں۔", "اس کمپیوٹر پر Chrome کے مینو میں صفحہ بطور ایپ انسٹال کرنے کا اختیار تلاش کریں۔ اگر یہ موجود نہ ہو تو ایپ براؤزر میں استعمال کریں۔"],
      installed: "ایپ پہلے ہی انسٹال ہے۔ آپ سیکھنا شروع کر سکتے ہیں۔",
      preview: "اس مقامی فائل سے ایپ انسٹال نہیں ہو سکتی۔ اپنے فون پر ایپ کا HTTPS والا لنک کھولیں۔",
    },
    hi: {
      name: "हिन्दी", title: "होम स्क्रीन पर जोड़ें", actions: ["भाषा बदलें", "अभी इंस्टॉल करें", "सीखना शुरू करें"],
      ios: ["ऐप का वेब लिंक Safari में खोलें।", "शेयर बटन पर टैप करें। अगर वह न दिखे, तो पेज मेनू खोलकर शेयर चुनें।", "होम स्क्रीन पर जोड़ें चुनें। अगर वेब ऐप के रूप में खोलने का विकल्प दिखे, तो उसे चालू करें। फिर जोड़ें पर टैप करें।"],
      android: ["ऐप का वेब लिंक Chrome में खोलें।", "तीन बिंदुओं वाले मेनू में ऐप इंस्टॉल करें या इंस्टॉल करें और शॉर्टकट बनाएं चुनें। कुछ वर्शन में होम स्क्रीन पर जोड़ें लिखा होता है।", "इंस्टॉल करें या जोड़ें पर टैप करें और स्क्रीन पर दिए गए निर्देशों का पालन करें।"],
      desktop: ["फ़ोन के लिए ऊपर iPhone या Android चुनें।", "इस कंप्यूटर पर Chrome के मेनू में पेज को ऐप के तौर पर इंस्टॉल करने का विकल्प ढूँढें। अगर वह न मिले, तो ऐप को ब्राउज़र में इस्तेमाल करें।"],
      installed: "ऐप पहले से इंस्टॉल है। आप सीखना शुरू कर सकते हैं।",
      preview: "इस स्थानीय फ़ाइल से ऐप इंस्टॉल नहीं किया जा सकता। अपने फ़ोन पर ऐप का HTTPS लिंक खोलें।",
    },
    uk: {
      name: "Українська", title: "Додати на початковий екран", actions: ["Змінити мову", "Установити зараз", "Почати навчання"],
      ios: ["Відкрийте посилання на застосунок у Safari.", "Торкніться кнопки «Поширити». Якщо її не видно, відкрийте меню сторінки та виберіть «Поширити».", "Виберіть додавання на початковий екран. Якщо є опція відкриття як вебзастосунку, увімкніть її. Потім натисніть «Додати»."],
      android: ["Відкрийте посилання на застосунок у Chrome.", "У меню з трьома крапками виберіть установлення застосунку або встановлення й створення ярлика. У деяких версіях пункт називається «Додати на головний екран».", "Натисніть «Установити» або «Додати» й дотримуйтеся вказівок на екрані."],
      desktop: ["Для телефона виберіть вище iPhone або Android.", "На цьому комп’ютері знайдіть у меню Chrome пункт установлення сторінки як застосунку. Якщо його немає, користуйтеся застосунком у браузері."],
      installed: "Застосунок уже встановлено. Можна починати навчання.",
      preview: "Із локального файлу встановити застосунок не можна. Відкрийте його HTTPS-посилання на телефоні.",
    },
    ru: {
      name: "Русский", title: "Добавить на экран «Домой»", actions: ["Изменить язык", "Установить сейчас", "Начать учиться"],
      ios: ["Откройте ссылку на приложение в Safari.", "Нажмите «Поделиться». Если кнопки не видно, откройте меню страницы и выберите «Поделиться».", "Выберите добавление на экран «Домой». Если есть пункт «Открыть как веб-приложение», включите его. Затем нажмите «Добавить»."],
      android: ["Откройте ссылку на приложение в Chrome.", "В меню с тремя точками выберите установку приложения или установку и создание ярлыка. В некоторых версиях пункт называется «Добавить на главный экран».", "Нажмите «Установить» или «Добавить» и следуйте инструкциям на экране."],
      desktop: ["Для телефона выберите выше iPhone или Android.", "На этом компьютере найдите в меню Chrome установку страницы как приложения. Если такого пункта нет, пользуйтесь приложением в браузере."],
      installed: "Приложение уже установлено. Можно начать заниматься.",
      preview: "Из локального файла приложение не установить. Откройте на телефоне HTTPS-ссылку на приложение.",
    },
    en: {
      name: "English", title: "Add to your Home Screen", actions: ["Change language", "Install now", "Start learning"],
      ios: ["Open the app link in Safari.", "Tap Share. If it isn’t visible, open the Page Menu, then tap Share.", "Choose Add to Home Screen. Turn on Open as Web App if offered, then tap Add."],
      android: ["Open the app link in Chrome.", "Open the three-dot menu and choose Install app or Install and create shortcut. Some versions say Add to Home screen.", "Tap Install or Add and follow the on-screen instructions."],
      desktop: ["For a phone, choose iPhone or Android above.", "On this computer, look for Install page as app in the Chrome menu. If it’s unavailable, keep using the app in your browser."],
      installed: "The app is already installed. You can start learning.",
      preview: "You can’t install the app from this local file. Open its HTTPS link on your phone.",
    },
    fa: {
      name: "فارسی", dir: "rtl", title: "افزودن به صفحهٔ اصلی", actions: ["تغییر زبان", "نصب برنامه", "شروع یادگیری"],
      ios: ["پیوند برنامه را در Safari باز کنید.", "روی دکمهٔ اشتراک‌گذاری بزنید. اگر آن را نمی‌بینید، منوی صفحه را باز کنید و اشتراک‌گذاری را انتخاب کنید.", "افزودن به صفحهٔ اصلی را انتخاب کنید. اگر گزینهٔ باز کردن به‌عنوان برنامهٔ وب نمایش داده شد، آن را فعال کنید. سپس روی افزودن بزنید."],
      android: ["پیوند برنامه را در Chrome باز کنید.", "از منوی سه‌نقطه، نصب برنامه یا نصب و ایجاد میان‌بر را انتخاب کنید. در بعضی نسخه‌ها گزینهٔ افزودن به صفحهٔ اصلی نمایش داده می‌شود.", "روی نصب یا افزودن بزنید و دستورهای روی صفحه را دنبال کنید."],
      desktop: ["برای تلفن، در بالا iPhone یا Android را انتخاب کنید.", "در این رایانه، از منوی Chrome گزینهٔ نصب صفحه به‌عنوان برنامه را پیدا کنید. اگر این گزینه نیست، برنامه را در مرورگر استفاده کنید."],
      installed: "برنامه از قبل نصب شده است. می‌توانید یادگیری را شروع کنید.",
      preview: "از این فایل محلی نمی‌توان برنامه را نصب کرد. پیوند HTTPS برنامه را در تلفن باز کنید.",
    },
    "pt-BR": {
      name: "Português (Brasil)", title: "Adicionar à tela inicial", actions: ["Mudar idioma", "Instalar agora", "Começar a estudar"],
      ios: ["Abra o link do app no Safari.", "Toque em Compartilhar. Se o botão não aparecer, abra o menu da página e toque em Compartilhar.", "Selecione Adicionar à Tela de Início. Se aparecer Abrir como App da Web, ative essa opção. Depois toque em Adicionar."],
      android: ["Abra o link do app no Chrome.", "No menu de três pontos, selecione Instalar app ou Instalar e criar atalho. Em algumas versões, o nome é Adicionar à tela inicial.", "Toque em Instalar ou Adicionar e siga as instruções na tela."],
      desktop: ["Para um celular, escolha iPhone ou Android acima.", "Neste computador, procure a opção de instalar a página como app no menu do Chrome. Se ela não aparecer, use o app no navegador."],
      installed: "O app já está instalado. Você pode começar a estudar.",
      preview: "Não é possível instalar o app a partir deste arquivo local. Abra o link HTTPS do app no celular.",
    },
    "zh-Hans": {
      name: "简体中文", title: "添加到主屏幕", actions: ["更改语言", "立即安装", "开始学习"],
      ios: ["用 Safari 打开此应用的网页链接。", "轻点“分享”。如果没有看到该按钮，请先打开页面菜单，再轻点“分享”。", "选择“添加到主屏幕”。如果出现“作为网页 App 打开”，请将其打开，然后轻点“添加”。"],
      android: ["用 Chrome 打开此应用的网页链接。", "打开三点菜单，选择“安装应用”或“安装并创建快捷方式”。部分版本显示为“添加到主屏幕”。", "轻点“安装”或“添加”，然后按照屏幕提示操作。"],
      desktop: ["如果要在手机上安装，请在上方选择 iPhone 或 Android。", "在这台电脑的 Chrome 菜单中查找将网页安装为应用的选项。如果没有该选项，可以继续在浏览器中使用。"],
      installed: "此应用已安装，可以开始学习。",
      preview: "无法从本地文件安装此应用。请在手机上打开应用的 HTTPS 链接。",
    },
    de: {
      name: "Deutsch", title: "Zum Startbildschirm hinzufügen", actions: ["Sprache ändern", "Jetzt installieren", "Weiter zum Lernen"],
      ios: ["Öffne den App-Link in Safari.", "Tippe auf „Teilen“. Falls die Schaltfläche nicht sichtbar ist, öffne zuerst das Seitenmenü und tippe dort auf „Teilen“.", "Wähle „Zum Home-Bildschirm“. Aktiviere „Als Web-App öffnen“, falls angeboten, und tippe auf „Hinzufügen“."],
      android: ["Öffne den App-Link in Chrome.", "Öffne das Drei-Punkte-Menü und wähle „App installieren“ oder „Installieren und Verknüpfung erstellen“. In manchen Versionen heißt es „Zum Startbildschirm hinzufügen“.", "Tippe auf „Installieren“ oder „Hinzufügen“ und folge den Anweisungen auf dem Bildschirm."],
      desktop: ["Wähle oben iPhone oder Android, um die Anleitung für dein Handy zu sehen.", "Suche auf diesem Computer im Chrome-Menü nach „Seite als App installieren“. Falls das nicht angeboten wird, kannst du im Browser weiterlernen."],
      installed: "Die App ist bereits installiert. Du kannst direkt mit dem Lernen beginnen.",
      preview: "Diese lokale Datei ist nur eine Vorschau. Öffne zur Installation den HTTPS-Link der App auf deinem Handy.",
    },
  };

  function detectDevice() {
    const { userAgent, platform, maxTouchPoints, userAgentData } = navigator;
    if (/iPhone|iPad|iPod/i.test(userAgent) || (platform === "MacIntel" && maxTouchPoints > 1)) return "ios";
    if (userAgentData?.platform === "Android" || /Android/i.test(userAgent)) return "android";
    return "desktop";
  }

  function getSavedLanguage() {
    try {
      const language = localStorage.getItem(storageKey);
      return Object.hasOwn(languages, language) || language === skipped ? language : null;
    } catch {
      return null;
    }
  }

  window.getSelectedLearningLanguage = () => {
    const language = getSavedLanguage();
    return language === skipped ? null : language;
  };

  const navigationTips = {
    ur: ["اگر سائیڈ مینو نظر نہیں آ رہا تو ☰ دبائیں۔", "زبان کے لیے «Sprache & Installation» اور پھر «Sprache ändern» دبائیں۔", "کتاب بدلنے کے لیے «Bücher & Kapitel» میں کتاب کھولیں اور باب منتخب کریں۔", "سمجھ گیا"],
    hi: ["अगर साइड मेनू नहीं दिख रहा है, तो ☰ दबाएँ।", "भाषा के लिए «Sprache & Installation» और फिर «Sprache ändern» चुनें।", "किताब बदलने के लिए «Bücher & Kapitel» में किताब खोलें और अध्याय चुनें।", "समझ गया"],
    uk: ["Якщо бічного меню не видно, натисніть ☰.", "Щоб змінити мову, виберіть «Sprache & Installation», а потім «Sprache ändern».", "Щоб змінити книгу, розгорніть її в «Bücher & Kapitel» і виберіть розділ.", "Зрозуміло"],
    ru: ["Если боковое меню не видно, нажмите ☰.", "Чтобы сменить язык, выберите «Sprache & Installation», затем «Sprache ändern».", "Чтобы сменить книгу, откройте её в разделе «Bücher & Kapitel» и выберите главу.", "Понятно"],
    en: ["Open the sidebar with ☰ if it isn’t already visible.", "Language: choose “Sprache & Installation”, then “Sprache ändern”.", "Book and chapter: expand a book under “Bücher & Kapitel” and select a chapter.", "Got it"],
    fa: ["اگر منوی کناری دیده نمی‌شود، روی ☰ بزنید.", "برای تغییر زبان، «Sprache & Installation» و سپس «Sprache ändern» را انتخاب کنید.", "برای تغییر کتاب، در «Bücher & Kapitel» یک کتاب را باز کنید و فصل را انتخاب کنید.", "متوجه شدم"],
    "pt-BR": ["Se o menu lateral não estiver visível, toque em ☰.", "Para mudar o idioma, selecione «Sprache & Installation» e depois «Sprache ändern».", "Para mudar de livro, abra um livro em «Bücher & Kapitel» e escolha o capítulo.", "Entendi"],
    "zh-Hans": ["如果看不到侧边栏，请点按 ☰。", "更改语言：先选“Sprache & Installation”，再选“Sprache ändern”。", "更换书和章节：在“Bücher & Kapitel”中展开一本书，再选择章节。", "明白了"],
  };

  window.getNavigationTipCopy = (code) => {
    const text = Object.hasOwn(navigationTips, code) ? navigationTips[code] : null;
    return text ? { text, name: languages[code].name, dir: languages[code].dir || "ltr" } : null;
  };

  window.createInstallGuide = ({ isInstalled, canPrompt, promptInstall, onLanguageChange }) => {
    const get = (id) => document.getElementById(id);
    const dialog = get("installGuideDialog");
    const heading = get("installGuideHeading");
    const chooser = get("installLanguageStep");
    const guide = get("installDeviceStep");
    const devices = get("installDevices");
    const instructions = get("installInstructions");
    const buttons = ["changeInstallLanguage", "nativeInstallButton", "finishInstallGuide"].map(get);
    const buttonGroup = get("installLanguages");
    const actualDevice = detectDevice();
    let device = actualDevice;
    let language = getSavedLanguage();

    const hasLanguage = () => Object.hasOwn(languages, language);
    const remember = (value) => {
      language = value;
      try { localStorage.setItem(storageKey, value); } catch { /* Keep the choice in memory. */ }
    };

    function renderInstructions() {
      const installed = isInstalled();
      const preview = location.protocol === "file:" || !window.isSecureContext;
      devices.hidden = installed;
      devices.querySelectorAll("button").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.installDevice === device));
      });

      const codes = language === "de" ? ["de"] : ["de", language];
      instructions.replaceChildren(...codes.map((code) => {
        const copy = languages[code];
        const panel = document.createElement("section");
        panel.className = "install-guide__panel";
        panel.lang = code;
        panel.dir = copy.dir || "ltr";
        const title = document.createElement("h3");
        title.textContent = copy.name;
        panel.append(title);
        if (installed) {
          const note = document.createElement("p");
          note.textContent = copy.installed;
          panel.append(note);
          return panel;
        }
        if (preview) {
          const note = document.createElement("p");
          note.className = "install-guide__notice";
          note.textContent = copy.preview;
          panel.append(note);
        }
        const deviceTitle = document.createElement("p");
        deviceTitle.className = "install-guide__panel-title";
        deviceTitle.textContent = copy.title;
        const steps = document.createElement("ol");
        copy[device].forEach((step) => {
          const li = document.createElement("li");
          li.textContent = step;
          steps.append(li);
        });
        panel.append(deviceTitle, steps);
        return panel;
      }));

      buttons.forEach((button, index) => {
        button.textContent = languages.de.actions[index];
        if (language === "de") return;
        const translation = document.createElement("span");
        translation.lang = language;
        translation.dir = languages[language].dir || "ltr";
        translation.textContent = languages[language].actions[index];
        button.append(translation);
      });
      buttons[1].hidden = installed || preview || device !== actualDevice || device === "ios" || !canPrompt();
    }

    function display(showChooser) {
      chooser.hidden = !showChooser;
      guide.hidden = showChooser;
      heading.textContent = showChooser ? "Welche Sprache sprichst du?" : "App auf dem Gerät nutzen";
      if (!showChooser) renderInstructions();
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      heading.focus();
    }

    for (const [code, copy] of Object.entries(languages)) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "secondary-button";
      button.lang = code;
      button.dir = copy.dir || "ltr";
      button.textContent = copy.name;
      button.addEventListener("click", () => {
        remember(code);
        onLanguageChange?.(code);
        display(false);
      });
      buttonGroup.append(button);
    }
    devices.addEventListener("click", (event) => {
      const button = event.target.closest("[data-install-device]");
      if (!button) return;
      device = button.dataset.installDevice;
      renderInstructions();
    });
    buttons[0].addEventListener("click", () => display(true));
    buttons[1].addEventListener("click", promptInstall);
    buttons[2].addEventListener("click", () => dialog.close());
    get("skipInstallGuide").addEventListener("click", () => {
      if (!hasLanguage()) remember(skipped);
      dialog.close();
    });
    dialog.addEventListener("cancel", () => {
      if (!hasLanguage()) remember(skipped);
    });

    return {
      firstVisit() { if (!hasLanguage() && language !== skipped) display(true); },
      open() { device = actualDevice; display(!hasLanguage()); },
      refresh() { if (dialog.open && !guide.hidden) renderInstructions(); },
    };
  };
})();
