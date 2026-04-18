(function () {
  const PROGRESS_STORAGE_KEY = "c-presentation-progress-v1";
  const RELOAD_STORAGE_KEY = "c-presentation-reload-v1";
  const progressListeners = new Set();
  const reloadListeners = new Set();
  const channel =
    typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel("c-presentation-progress")
      : null;

  function buildProjectId(project) {
    if (!project) {
      return "";
    }

    const files = Array.isArray(project.files) ? project.files.join("|") : "";
    const steps = Array.isArray(project.steps)
      ? project.steps
          .map((step, index) =>
            [
              index,
              step.filename ?? "",
              step.startLine ?? "",
              step.endLine ?? "",
              step.note ?? "",
            ].join(":")
          )
          .join("|")
      : "";

    return `${files}::${steps}`;
  }

  function clampStepIndex(stepIndex, totalSteps) {
    if (!Number.isFinite(stepIndex) || totalSteps <= 0) {
      return null;
    }

    const whole = Math.trunc(stepIndex);
    return Math.min(Math.max(whole, 0), totalSteps - 1);
  }

  function normalizeProgress(progress) {
    if (!progress || typeof progress !== "object") {
      return null;
    }

    if (typeof progress.projectId !== "string" || !Number.isFinite(progress.stepIndex)) {
      return null;
    }

    return {
      projectId: progress.projectId,
      stepIndex: Math.trunc(progress.stepIndex),
      updatedAt: Number.isFinite(progress.updatedAt) ? progress.updatedAt : Date.now(),
    };
  }

  function normalizeReloadSignal(signal) {
    if (!signal || typeof signal !== "object") {
      return null;
    }

    return {
      requestedAt: Number.isFinite(signal.requestedAt)
        ? signal.requestedAt
        : Date.now(),
    };
  }

  function notifyProgress(progress) {
    if (!progress) {
      return;
    }

    for (const listener of progressListeners) {
      listener(progress);
    }
  }

  function notifyReload(signal) {
    if (!signal) {
      return;
    }

    for (const listener of reloadListeners) {
      listener(signal);
    }
  }

  function readProgress() {
    let rawValue;
    try {
      rawValue = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    } catch (error) {
      return null;
    }

    if (!rawValue) {
      return null;
    }

    try {
      return normalizeProgress(JSON.parse(rawValue));
    } catch (error) {
      return null;
    }
  }

  function writeProgress(progress) {
    const normalized = normalizeProgress(progress);
    if (!normalized) {
      return null;
    }

    try {
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
      // Ignore storage failures and still notify same-tab listeners.
    }

    notifyProgress(normalized);
    if (channel) {
      channel.postMessage({ type: "progress", payload: normalized });
    }

    return normalized;
  }

  function subscribe(listener) {
    progressListeners.add(listener);
    return () => {
      progressListeners.delete(listener);
    };
  }

  function requestReload(signal = {}) {
    const normalized = normalizeReloadSignal(signal);
    if (!normalized) {
      return null;
    }

    try {
      window.localStorage.setItem(RELOAD_STORAGE_KEY, JSON.stringify(normalized));
    } catch (error) {
      // Ignore storage failures and still notify same-tab listeners.
    }

    notifyReload(normalized);
    if (channel) {
      channel.postMessage({ type: "reload", payload: normalized });
    }

    return normalized;
  }

  function subscribeReload(listener) {
    reloadListeners.add(listener);
    return () => {
      reloadListeners.delete(listener);
    };
  }

  window.addEventListener("storage", (event) => {
    if (event.key === PROGRESS_STORAGE_KEY && event.newValue) {
      try {
        notifyProgress(normalizeProgress(JSON.parse(event.newValue)));
      } catch (error) {
        // Ignore malformed storage payloads.
      }
    }

    if (event.key === RELOAD_STORAGE_KEY && event.newValue) {
      try {
        notifyReload(normalizeReloadSignal(JSON.parse(event.newValue)));
      } catch (error) {
        // Ignore malformed storage payloads.
      }
    }
  });

  if (channel) {
    channel.addEventListener("message", (event) => {
      const data = event.data;
      if (!data || typeof data !== "object") {
        return;
      }

      if (data.type === "progress") {
        notifyProgress(normalizeProgress(data.payload));
        return;
      }

      if (data.type === "reload") {
        notifyReload(normalizeReloadSignal(data.payload));
        return;
      }

      notifyProgress(normalizeProgress(data));
    });
  }

  window.PresentationSync = {
    buildProjectId,
    clampStepIndex,
    readProgress,
    requestReload,
    subscribeReload,
    writeProgress,
    subscribe,
  };
})();
