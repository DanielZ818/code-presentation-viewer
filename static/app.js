const MONACO_BASE_URL =
  "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs";
const SCROLL_ANIMATION_THRESHOLD_LINES = 24;
const SCROLL_ANIMATION_MIN_MS = 160;
const SCROLL_ANIMATION_MAX_MS = 360;
const THEME_STORAGE_KEY = "c-presentation-theme-v1";

const state = {
  project: null,
  projectId: "",
  monaco: null,
  editor: null,
  models: new Map(),
  openFiles: [],
  currentFile: null,
  currentStepIndex: null,
  activeDecorations: [],
  scrollAnimationFrame: null,
  scrollAnimationToken: 0,
  unsubscribeProgress: null,
  unsubscribeReload: null,
  reloadPromise: null,
};

const elements = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  elements.folderLabel.textContent = document.body.dataset.targetFolder || "";
  void initialize();
});

function cacheElements() {
  elements.fileList = document.getElementById("file-list");
  elements.fileCount = document.getElementById("file-count");
  elements.folderLabel = document.getElementById("folder-label");
  elements.tabs = document.getElementById("tabs");
  elements.editor = document.getElementById("editor");
  elements.emptyState = document.getElementById("empty-state");
  elements.warningBanner = document.getElementById("warning-banner");
  elements.currentFileStatus = document.getElementById("current-file-status");
  elements.stepStatus = document.getElementById("step-status");
  elements.themeSelect = document.getElementById("theme-select");
  elements.reloadButton = document.getElementById("reload-script");
  elements.resetButton = document.getElementById("reset-step");
  elements.prevButton = document.getElementById("prev-step");
  elements.nextButton = document.getElementById("next-step");
}

function bindEvents() {
  elements.themeSelect.addEventListener("change", (event) => {
    applyTheme(event.target.value);
  });

  elements.reloadButton.addEventListener("click", () => {
    window.PresentationSync.requestReload({ requestedAt: Date.now() });
  });

  elements.resetButton.addEventListener("click", () => {
    void resetPresentation();
  });

  elements.prevButton.addEventListener("click", () => {
    void moveStep(-1);
  });

  elements.nextButton.addEventListener("click", () => {
    void moveStep(1);
  });

  window.addEventListener("keydown", (event) => {
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    const activeElement = document.activeElement;
    const tagName = activeElement?.tagName ?? "";
    const isTypingTarget =
      activeElement?.isContentEditable ||
      tagName === "INPUT" ||
      tagName === "TEXTAREA" ||
      tagName === "SELECT";

    if (isTypingTarget) {
      return;
    }

    if (event.key === "ArrowRight" && canMoveStep(1)) {
      event.preventDefault();
      void moveStep(1);
    }

    if (event.key === "ArrowLeft" && canMoveStep(-1)) {
      event.preventDefault();
      void moveStep(-1);
    }
  });
}

async function initialize() {
  try {
    applyTheme(readStoredTheme());
    state.monaco = await loadMonaco();
    configureMonacoTheme();
    createEditor();
    await loadProject();
  } catch (error) {
    showEmptyState(
      "The viewer could not start.",
      error instanceof Error ? error.message : "Unknown initialization error."
    );
  }
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

async function loadMonaco() {
  if (window.monaco) {
    return window.monaco;
  }

  await loadScript(`${MONACO_BASE_URL}/loader.min.js`);

  window.MonacoEnvironment = {
    getWorkerUrl() {
      const workerSource = `
        self.MonacoEnvironment = { baseUrl: '${MONACO_BASE_URL}/' };
        importScripts('${MONACO_BASE_URL}/base/worker/workerMain.js');
      `;
      return `data:text/javascript;charset=utf-8,${encodeURIComponent(workerSource)}`;
    },
  };

  return new Promise((resolve) => {
    window.require.config({ paths: { vs: MONACO_BASE_URL } });
    window.require(["vs/editor/editor.main"], () => resolve(window.monaco));
  });
}

function configureMonacoTheme() {
  state.monaco.editor.defineTheme("cDeckThemeDark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7CA16F" },
      { token: "keyword", foreground: "61AFEF" },
      { token: "string", foreground: "D7BA7D" },
      { token: "number", foreground: "B392F0" },
      { token: "type", foreground: "4EC9B0" },
    ],
    colors: {
      "editor.background": "#101010",
      "editor.foreground": "#E8E8E8",
      "editorLineNumber.foreground": "#6F6F6F",
      "editorLineNumber.activeForeground": "#F2F2F2",
      "editorCursor.foreground": "#F5F5F5",
      "editor.selectionBackground": "#2E2E2E",
      "editor.inactiveSelectionBackground": "#242424",
      "editorIndentGuide.background1": "#1D1D1D",
      "editorIndentGuide.activeBackground1": "#454545",
      "editorLineHighlightBackground": "#181818",
      "editorGutter.background": "#101010",
    },
  });

  state.monaco.editor.defineTheme("cDeckThemeLight", {
    base: "vs",
    inherit: true,
    rules: [
      { token: "comment", foreground: "008000" },
      { token: "keyword", foreground: "0000FF" },
      { token: "string", foreground: "A31515" },
      { token: "number", foreground: "098658" },
      { token: "type", foreground: "267F99" },
    ],
    colors: {
      "editor.background": "#FFFFFF",
      "editor.foreground": "#000000",
      "editorLineNumber.foreground": "#A1A1A1",
      "editorLineNumber.activeForeground": "#237893",
      "editorCursor.foreground": "#000000",
      "editor.selectionBackground": "#ADD6FF",
      "editor.inactiveSelectionBackground": "#E5EBF1",
      "editorIndentGuide.background1": "#D3D3D3",
      "editorIndentGuide.activeBackground1": "#939393",
      "editorLineHighlightBackground": "#F7F7F7",
      "editorGutter.background": "#FFFFFF",
    },
  });
}

function createEditor() {
  state.editor = state.monaco.editor.create(elements.editor, {
    value: "",
    language: "plaintext",
    readOnly: true,
    automaticLayout: true,
    minimap: { enabled: false },
    renderLineHighlight: "all",
    roundedSelection: true,
    scrollBeyondLastLine: false,
    wordWrap: "off",
    fontFamily: "JetBrains Mono, monospace",
    fontSize: 15,
    lineHeight: 24,
    cursorStyle: "line-thin",
    padding: { top: 18, bottom: 18 },
    theme: getMonacoThemeName(),
  });
}

function readStoredTheme() {
  try {
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    return storedTheme === "light" ? "light" : "dark";
  } catch (error) {
    return "dark";
  }
}

function getMonacoThemeName() {
  return document.body.dataset.theme === "light"
    ? "cDeckThemeLight"
    : "cDeckThemeDark";
}

function applyTheme(theme) {
  const nextTheme = theme === "light" ? "light" : "dark";
  document.body.dataset.theme = nextTheme;

  if (elements.themeSelect) {
    elements.themeSelect.value = nextTheme;
  }

  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
  } catch (error) {
    // Ignore storage failures and keep the current theme in memory.
  }

  if (state.monaco && state.editor) {
    state.monaco.editor.setTheme(getMonacoThemeName());
  }
}

async function loadProject({ preferredStepIndex = null } = {}) {
  const response = await fetch(`/api/project?ts=${Date.now()}`);
  if (!response.ok) {
    throw new Error("Failed to load project metadata.");
  }

  disposeModels();
  state.project = await response.json();
  state.projectId = window.PresentationSync.buildProjectId(state.project);
  bindProgressSync();
  bindReloadSync();
  state.currentStepIndex = getInitialStepIndex(preferredStepIndex);
  state.openFiles = [];
  state.currentFile = null;
  clearHighlight();

  renderWarnings();
  renderFiles();
  renderTabs();
  updateNavigationButtons();

  if (state.project.steps.length > 0) {
    await revealCurrentStep();
    publishProgress();
    return;
  }

  if (state.project.initialFile) {
    await openFile(state.project.initialFile);
    return;
  }

  showEmptyState(
    "No source files found.",
    "Edit TARGET_FOLDER in app.py so it points at a folder with top-level text source files."
  );
  updateStatusBar();
}

function renderWarnings() {
  const warnings = state.project?.warnings ?? [];
  if (warnings.length === 0) {
    elements.warningBanner.classList.add("hidden");
    elements.warningBanner.innerHTML = "";
    return;
  }

  const items = warnings
    .map((warning) => `<li>${escapeHtml(warning)}</li>`)
    .join("");

  elements.warningBanner.innerHTML = `
    <p class="warning-title">Project warnings</p>
    <ul class="warning-list">${items}</ul>
  `;
  elements.warningBanner.classList.remove("hidden");
}

function renderFiles() {
  const files = state.project?.files ?? [];
  elements.fileCount.textContent = String(files.length);

  if (files.length === 0) {
    elements.fileList.innerHTML =
      '<div class="empty-list">No top-level text source files were discovered.</div>';
    return;
  }

  elements.fileList.innerHTML = "";
  for (const filename of files) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "file-item";
    if (filename === state.currentFile) {
      button.classList.add("active");
    }
    if (state.openFiles.includes(filename)) {
      button.classList.add("open");
    }

    button.innerHTML = `
      <span class="file-icon" aria-hidden="true">${escapeHtml(
        getFileBadgeLabel(filename)
      )}</span>
      <span class="file-name">${escapeHtml(filename)}</span>
    `;
    button.addEventListener("click", () => {
      void openFile(filename);
    });
    elements.fileList.appendChild(button);
  }
}

function renderTabs() {
  if (state.openFiles.length === 0) {
    elements.tabs.innerHTML =
      '<div class="tab-placeholder">Open a file from the explorer to begin.</div>';
    return;
  }

  elements.tabs.innerHTML = "";
  for (const filename of state.openFiles) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tab-button";
    if (filename === state.currentFile) {
      button.classList.add("active");
    }

    button.innerHTML = `
      <span class="tab-dot" aria-hidden="true"></span>
      <span>${escapeHtml(filename)}</span>
    `;
    button.addEventListener("click", () => {
      void openFile(filename);
    });
    elements.tabs.appendChild(button);
  }
}

async function openFile(filename, { syncHighlight = true } = {}) {
  if (!state.project || !state.project.files.includes(filename)) {
    return;
  }

  const model = await ensureModel(filename);
  cancelScrollAnimation();
  if (!state.openFiles.includes(filename)) {
    state.openFiles.push(filename);
  }

  state.currentFile = filename;
  state.editor.setModel(model);
  hideEmptyState();

  renderFiles();
  renderTabs();
  updateStatusBar();

  if (syncHighlight) {
    syncHighlightToCurrentFile();
  }
}

async function ensureModel(filename) {
  const existing = state.models.get(filename);
  if (existing) {
    return existing;
  }

  const response = await fetch(`/api/file/${encodeURIComponent(filename)}`);
  if (!response.ok) {
    throw new Error(`Failed to load ${filename}.`);
  }

  const payload = await response.json();
  const uri = state.monaco.Uri.parse(`file:///${encodeURIComponent(filename)}`);
  const model = state.monaco.editor.createModel(
    payload.content,
    payload.language || detectMonacoLanguage(filename),
    uri
  );
  state.models.set(filename, model);
  return model;
}

function detectMonacoLanguage(filename) {
  const normalized = filename.toLowerCase();
  const directMap = {
    ".dockerignore": "plaintext",
    ".editorconfig": "ini",
    ".env": "shell",
    ".env.example": "shell",
    ".gitattributes": "plaintext",
    ".gitignore": "plaintext",
    "cmakelists.txt": "cmake",
    dockerfile: "dockerfile",
    makefile: "makefile",
  };

  if (Object.hasOwn(directMap, normalized)) {
    return directMap[normalized];
  }

  const lastDot = normalized.lastIndexOf(".");
  const extension = lastDot >= 0 ? normalized.slice(lastDot) : "";
  const extensionMap = {
    ".bat": "bat",
    ".c": "c",
    ".cc": "cpp",
    ".cmd": "bat",
    ".conf": "ini",
    ".cpp": "cpp",
    ".cs": "csharp",
    ".css": "css",
    ".dart": "dart",
    ".go": "go",
    ".graphql": "graphql",
    ".h": "c",
    ".hpp": "cpp",
    ".htm": "html",
    ".html": "html",
    ".ini": "ini",
    ".java": "java",
    ".js": "javascript",
    ".json": "json",
    ".jsx": "javascript",
    ".kt": "kotlin",
    ".kts": "kotlin",
    ".less": "less",
    ".lua": "lua",
    ".m": "objective-c",
    ".md": "markdown",
    ".mjs": "javascript",
    ".mm": "objective-cpp",
    ".php": "php",
    ".ps1": "powershell",
    ".py": "python",
    ".r": "r",
    ".rb": "ruby",
    ".rs": "rust",
    ".sass": "scss",
    ".scala": "scala",
    ".scss": "scss",
    ".sh": "shell",
    ".sql": "sql",
    ".svg": "xml",
    ".swift": "swift",
    ".toml": "ini",
    ".ts": "typescript",
    ".tsx": "typescript",
    ".txt": "plaintext",
    ".vb": "vb",
    ".xml": "xml",
    ".yaml": "yaml",
    ".yml": "yaml",
  };

  return extensionMap[extension] || "plaintext";
}

function getFileBadgeLabel(filename) {
  const normalized = filename.toLowerCase();
  const specialLabels = {
    dockerfile: "DKR",
    makefile: "MK",
    "cmakelists.txt": "CMK",
  };

  if (Object.hasOwn(specialLabels, normalized)) {
    return specialLabels[normalized];
  }

  const lastDot = normalized.lastIndexOf(".");
  if (lastDot < 0 || lastDot === normalized.length - 1) {
    return "TXT";
  }

  const label = normalized.slice(lastDot + 1).toUpperCase();
  return label.slice(0, 3);
}

function canMoveStep(direction) {
  if (state.currentStepIndex === null || !state.project?.steps?.length) {
    return false;
  }

  const nextIndex = state.currentStepIndex + direction;
  return nextIndex >= 0 && nextIndex < state.project.steps.length;
}

async function moveStep(direction) {
  if (!canMoveStep(direction)) {
    return false;
  }

  return setCurrentStepIndex(state.currentStepIndex + direction);
}

async function resetPresentation() {
  if (state.project?.steps?.length) {
    return setCurrentStepIndex(0);
  }

  if (state.project?.initialFile) {
    await openFile(state.project.initialFile);
    clearHighlight();
    updateNavigationButtons();
  }

  return false;
}

async function revealCurrentStep(previousStep = null) {
  if (state.currentStepIndex === null) {
    cancelScrollAnimation();
    clearHighlight();
    updateStatusBar();
    updateNavigationButtons();
    return;
  }

  const step = state.project.steps[state.currentStepIndex];
  clearHighlight();
  await openFile(step.filename, { syncHighlight: false });
  applyHighlight(step);
  await moveViewportToStep(step, previousStep);
  updateStatusBar();
  updateNavigationButtons();
}

function bindProgressSync() {
  if (typeof state.unsubscribeProgress === "function") {
    state.unsubscribeProgress();
  }

  state.unsubscribeProgress = window.PresentationSync.subscribe((progress) => {
    if (!state.project || progress.projectId !== state.projectId) {
      return;
    }

    const nextIndex = window.PresentationSync.clampStepIndex(
      progress.stepIndex,
      state.project.steps.length
    );
    if (nextIndex === null || nextIndex === state.currentStepIndex) {
      return;
    }

    const previousStep =
      state.currentStepIndex === null ? null : state.project.steps[state.currentStepIndex];
    state.currentStepIndex = nextIndex;
    void revealCurrentStep(previousStep);
  });
}

function bindReloadSync() {
  if (typeof state.unsubscribeReload === "function") {
    state.unsubscribeReload();
  }

  state.unsubscribeReload = window.PresentationSync.subscribeReload(() => {
    void reloadProject();
  });
}

function getInitialStepIndex(preferredStepIndex = null) {
  if (!state.project?.steps?.length) {
    return null;
  }

  const preferred = window.PresentationSync.clampStepIndex(
    preferredStepIndex,
    state.project.steps.length
  );
  if (preferred !== null) {
    return preferred;
  }

  const savedProgress = window.PresentationSync.readProgress();
  if (!savedProgress || savedProgress.projectId !== state.projectId) {
    return 0;
  }

  return window.PresentationSync.clampStepIndex(
    savedProgress.stepIndex,
    state.project.steps.length
  );
}

function reloadProject() {
  if (state.reloadPromise) {
    return state.reloadPromise;
  }

  const preferredStepIndex = state.currentStepIndex;
  state.reloadPromise = loadProject({ preferredStepIndex }).finally(() => {
    state.reloadPromise = null;
  });
  return state.reloadPromise;
}

async function setCurrentStepIndex(nextIndex) {
  if (!state.project?.steps?.length) {
    return false;
  }

  const clampedIndex = window.PresentationSync.clampStepIndex(
    nextIndex,
    state.project.steps.length
  );
  if (clampedIndex === null || clampedIndex === state.currentStepIndex) {
    return false;
  }

  const previousStep =
    state.currentStepIndex === null ? null : state.project.steps[state.currentStepIndex];
  state.currentStepIndex = clampedIndex;
  await revealCurrentStep(previousStep);
  publishProgress();
  return true;
}

function publishProgress() {
  if (state.currentStepIndex === null || !state.projectId) {
    return;
  }

  window.PresentationSync.writeProgress({
    projectId: state.projectId,
    stepIndex: state.currentStepIndex,
    updatedAt: Date.now(),
  });
}

function syncHighlightToCurrentFile() {
  if (state.currentStepIndex === null) {
    clearHighlight();
    updateNavigationButtons();
    return;
  }

  const step = state.project.steps[state.currentStepIndex];
  if (step.filename !== state.currentFile) {
    clearHighlight();
    updateNavigationButtons();
    return;
  }

  applyHighlight(step);
  snapViewportToStep(step);
  updateNavigationButtons();
}

function applyHighlight(step) {
  const model = state.editor.getModel();
  if (!model || step.filename !== state.currentFile) {
    clearHighlight();
    return;
  }

  const endColumn = model.getLineMaxColumn(step.endLine);
  const isSingleLine = step.startLine === step.endLine;

  state.activeDecorations = state.editor.deltaDecorations(state.activeDecorations, [
    {
      range: new state.monaco.Range(step.startLine, 1, step.endLine, endColumn),
      options: {
        isWholeLine: true,
        className: isSingleLine
          ? "script-highlight script-highlight-single"
          : "script-highlight",
        linesDecorationsClassName: "script-highlight-gutter",
      },
    },
  ]);
}

function clearHighlight() {
  if (!state.editor) {
    state.activeDecorations = [];
    return;
  }

  state.activeDecorations = state.editor.deltaDecorations(state.activeDecorations, []);
}

function disposeModels() {
  cancelScrollAnimation();
  for (const model of state.models.values()) {
    model.dispose();
  }
  state.models.clear();
}

async function moveViewportToStep(step, previousStep) {
  if (!state.editor?.getModel()) {
    return;
  }

  const targetScrollTop = getTargetScrollTop(step);
  if (!shouldAnimateScroll(previousStep, step)) {
    snapEditorScroll(targetScrollTop);
    return;
  }

  await animateEditorScroll(targetScrollTop);
}

function snapViewportToStep(step) {
  if (!state.editor?.getModel()) {
    return;
  }

  snapEditorScroll(getTargetScrollTop(step));
}

function shouldAnimateScroll(previousStep, nextStep) {
  if (!previousStep || previousStep.filename !== nextStep.filename) {
    return false;
  }

  const lineJump =
    Math.abs(getStepAnchorLine(previousStep) - getStepAnchorLine(nextStep));
  return lineJump >= SCROLL_ANIMATION_THRESHOLD_LINES;
}

function getStepAnchorLine(step) {
  const span = step.endLine - step.startLine;
  if (span > 18) {
    return step.startLine;
  }

  return Math.round((step.startLine + step.endLine) / 2);
}

function getTargetScrollTop(step) {
  const layout = state.editor.getLayoutInfo();
  const viewportHeight = Math.max(layout.height - 24, 0);
  const lineHeight = state.editor.getOption(
    state.monaco.editor.EditorOption.lineHeight
  );
  const rangeHeight = Math.max(
    (step.endLine - step.startLine + 1) * lineHeight,
    lineHeight
  );
  const startTop = state.editor.getTopForLineNumber(step.startLine);

  let targetScrollTop;
  if (rangeHeight > viewportHeight * 0.78) {
    targetScrollTop = startTop - viewportHeight * 0.18;
  } else {
    const centerTop = startTop + rangeHeight / 2;
    targetScrollTop = centerTop - viewportHeight / 2;
  }

  const maxScrollTop = Math.max(
    state.editor.getScrollHeight() - layout.height,
    0
  );
  return clamp(targetScrollTop, 0, maxScrollTop);
}

function snapEditorScroll(targetScrollTop) {
  cancelScrollAnimation();
  state.editor.setScrollTop(targetScrollTop);
}

function animateEditorScroll(targetScrollTop) {
  cancelScrollAnimation();

  const startScrollTop = state.editor.getScrollTop();
  const distance = targetScrollTop - startScrollTop;
  if (Math.abs(distance) < 8) {
    state.editor.setScrollTop(targetScrollTop);
    return Promise.resolve();
  }

  const animationToken = ++state.scrollAnimationToken;
  const duration = clamp(
    SCROLL_ANIMATION_MIN_MS + Math.abs(distance) * 0.08,
    SCROLL_ANIMATION_MIN_MS,
    SCROLL_ANIMATION_MAX_MS
  );

  return new Promise((resolve) => {
    const startedAt = performance.now();

    const tick = (timestamp) => {
      if (animationToken !== state.scrollAnimationToken) {
        resolve();
        return;
      }

      const elapsed = timestamp - startedAt;
      const progress = clamp(elapsed / duration, 0, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);

      state.editor.setScrollTop(startScrollTop + distance * easedProgress);

      if (progress < 1) {
        state.scrollAnimationFrame = requestAnimationFrame(tick);
        return;
      }

      state.scrollAnimationFrame = null;
      state.editor.setScrollTop(targetScrollTop);
      resolve();
    };

    state.scrollAnimationFrame = requestAnimationFrame(tick);
  });
}

function cancelScrollAnimation() {
  if (state.scrollAnimationFrame !== null) {
    cancelAnimationFrame(state.scrollAnimationFrame);
    state.scrollAnimationFrame = null;
  }

  state.scrollAnimationToken += 1;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function updateNavigationButtons() {
  const totalSteps = state.project?.steps?.length ?? 0;
  elements.prevButton.disabled = totalSteps === 0 || !canMoveStep(-1);
  elements.nextButton.disabled = totalSteps === 0 || !canMoveStep(1);
}

function updateStatusBar() {
  elements.currentFileStatus.textContent = state.currentFile
    ? `File: ${state.currentFile}`
    : "No file loaded";

  if (state.currentStepIndex === null || !state.project?.steps?.length) {
    elements.stepStatus.textContent = "No script step";
    return;
  }

  const step = state.project.steps[state.currentStepIndex];
  const rangeLabel =
    step.startLine === step.endLine
      ? `line ${step.startLine}`
      : `lines ${step.startLine}-${step.endLine}`;
  const noteSuffix = step.note ? ` | ${step.note}` : "";

  elements.stepStatus.textContent = `Step ${state.currentStepIndex + 1}/${
    state.project.steps.length
  }: ${step.filename} ${rangeLabel}${noteSuffix}`;
}

function showEmptyState(title, copy) {
  elements.emptyState.innerHTML = `
    <div>
      <p class="empty-title">${escapeHtml(title)}</p>
      <p class="empty-copy">${escapeHtml(copy)}</p>
    </div>
  `;
  elements.emptyState.classList.remove("hidden");
  elements.editor.classList.add("hidden");
}

function hideEmptyState() {
  elements.emptyState.classList.add("hidden");
  elements.editor.classList.remove("hidden");
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}
