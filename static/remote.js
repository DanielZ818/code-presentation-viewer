const state = {
  project: null,
  projectId: "",
  currentStepIndex: null,
  unsubscribeProgress: null,
  unsubscribeReload: null,
  reloadPromise: null,
};

const elements = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  elements.folder.textContent = document.body.dataset.targetFolder || "";
  void initialize();
});

function cacheElements() {
  elements.note = document.getElementById("remote-note");
  elements.stepCount = document.getElementById("remote-step-count");
  elements.location = document.getElementById("remote-location");
  elements.folder = document.getElementById("remote-folder");
  elements.scriptLine = document.getElementById("remote-script-line");
  elements.warningBanner = document.getElementById("remote-warning-banner");
  elements.stepTotal = document.getElementById("remote-step-total");
  elements.stepList = document.getElementById("remote-step-list");
  elements.reloadButton = document.getElementById("remote-reload");
  elements.resetButton = document.getElementById("remote-reset");
  elements.prevButton = document.getElementById("remote-prev");
  elements.nextButton = document.getElementById("remote-next");
}

function bindEvents() {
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
  await loadProject();
}

async function loadProject({ preferredStepIndex = null } = {}) {
  const response = await fetch(`/api/project?ts=${Date.now()}`);
  if (!response.ok) {
    throw new Error("Failed to load project metadata.");
  }

  state.project = await response.json();
  state.projectId = window.PresentationSync.buildProjectId(state.project);
  bindProgressSync();
  bindReloadSync();

  const initialIndex = getInitialStepIndex(preferredStepIndex);
  state.currentStepIndex = initialIndex;

  renderWarnings();
  renderStepList();
  renderCurrentStep();

  if (initialIndex !== null) {
    publishProgress();
  }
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

    state.currentStepIndex = nextIndex;
    renderCurrentStep();
    renderStepList();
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

function renderWarnings() {
  const warnings = state.project?.warnings ?? [];
  if (warnings.length === 0) {
    elements.warningBanner.classList.add("hidden");
    elements.warningBanner.innerHTML = "";
    return;
  }

  const items = warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("");
  elements.warningBanner.innerHTML = `
    <p class="warning-title">Project warnings</p>
    <ul class="warning-list">${items}</ul>
  `;
  elements.warningBanner.classList.remove("hidden");
}

function renderCurrentStep() {
  const totalSteps = state.project?.steps?.length ?? 0;
  elements.stepTotal.textContent = String(totalSteps);
  elements.prevButton.disabled = totalSteps === 0 || !canMoveStep(-1);
  elements.nextButton.disabled = totalSteps === 0 || !canMoveStep(1);

  if (state.currentStepIndex === null || totalSteps === 0) {
    elements.stepCount.textContent = "No script steps";
    elements.location.textContent = "No active location";
    elements.scriptLine.textContent = "-";
    elements.note.textContent = "Add entries to script.txt to create presenter notes.";
    elements.note.classList.add("remote-note-empty");
    return;
  }

  const step = state.project.steps[state.currentStepIndex];
  elements.stepCount.textContent = `Step ${state.currentStepIndex + 1} of ${totalSteps}`;
  elements.location.textContent = `${step.filename} ${formatRange(step)}`;
  elements.scriptLine.textContent = String(step.scriptLineNumber ?? "-");
  elements.note.textContent = step.note || "No presenter note for this step.";
  elements.note.classList.toggle("remote-note-empty", !step.note);
}

function renderStepList() {
  const steps = state.project?.steps ?? [];
  if (steps.length === 0) {
    elements.stepList.innerHTML =
      '<div class="remote-empty-copy">No parsed script steps were found.</div>';
    return;
  }

  elements.stepList.innerHTML = "";
  steps.forEach((step, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "remote-step-button";
    if (index === state.currentStepIndex) {
      button.classList.add("active");
    }

    button.innerHTML = `
      <span class="remote-step-number">${index + 1}</span>
      <span class="remote-step-copy">
        <span class="remote-step-location">${escapeHtml(
          `${step.filename} ${formatRange(step)}`
        )}</span>
        <span class="remote-step-note">${escapeHtml(
          step.note || "No presenter note for this step."
        )}</span>
      </span>
    `;
    button.addEventListener("click", () => {
      void setCurrentStepIndex(index);
    });
    elements.stepList.appendChild(button);
  });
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
  if (!state.project?.steps?.length) {
    return false;
  }

  return setCurrentStepIndex(0);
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

  state.currentStepIndex = clampedIndex;
  renderCurrentStep();
  renderStepList();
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

function formatRange(step) {
  return step.startLine === step.endLine
    ? `line ${step.startLine}`
    : `lines ${step.startLine}-${step.endLine}`;
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = value;
  return div.innerHTML;
}
