(() => {
  "use strict";

  const config = window.AIPMLAB_CONFIG || {};
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function track(event, detail = {}) {
    const payload = { event, ...detail };
    window.dispatchEvent(new CustomEvent("aipmlab:analytics", { detail: payload }));
    if (Array.isArray(window.dataLayer)) window.dataLayer.push(payload);
  }

  document.querySelectorAll("[data-track]").forEach((el) => el.addEventListener("click", () => track(el.dataset.track)));
  document.querySelectorAll('a[target="_blank"]').forEach((el) => el.addEventListener("click", () => track("outbound_link", { href: el.href })));
  document.querySelectorAll("[data-placeholder]").forEach((el) => el.addEventListener("click", (event) => event.preventDefault()));
  document.querySelector("[data-year]").textContent = new Date().getFullYear();

  const header = document.querySelector("[data-header]");
  const menu = document.querySelector("[data-menu]");
  const nav = document.querySelector("#site-nav");
  const setHeader = () => header.classList.toggle("scrolled", scrollY > 24);
  setHeader();
  addEventListener("scroll", setHeader, { passive: true });
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") !== "true";
    menu.setAttribute("aria-expanded", String(open));
    menu.querySelector(".sr-only").textContent = open ? "Close menu" : "Open menu";
    nav.classList.toggle("open", open);
    document.body.classList.toggle("menu-open", open);
  });
  nav.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
    menu.setAttribute("aria-expanded", "false"); nav.classList.remove("open"); document.body.classList.remove("menu-open");
  }));
  addEventListener("keydown", (event) => { if (event.key === "Escape" && nav.classList.contains("open")) menu.click(); });

  const hero = document.querySelector("[data-scroll-hero]");
  const media = hero.querySelector(".hero-media");
  const canvas = hero.querySelector("[data-hero-canvas]");
  const context = canvas.getContext("2d", { alpha: false, desynchronized: true });
  const messages = [...hero.querySelectorAll(".stage-messages p")];
  const progressBar = hero.querySelector("[data-progress]");
  const loader = hero.querySelector("[data-sequence-loader]");
  const loaderProgress = hero.querySelector("[data-loader-progress]");
  const loaderCount = hero.querySelector("[data-loader-count]");
  const FRAME_COUNT = 60;
  const DWELL_WIDTH = .04;
  const DWELL_PEAK = 2.8;
  const LERP_FACTOR = .11;
  const DWELL_CENTERS = [.125, .375, .625, .875];
  const reducedSequence = reducedMotion.matches;
  let mobileSequence = matchMedia("(max-width: 760px)").matches;
  let frames = new Array(FRAME_COUNT);
  let sequenceVersion = 0;
  let loadedCount = 0;
  let settledCount = 0;
  let progress = 0;
  let targetFrame = 0;
  let currentFrame = 0;
  let raf = 0;
  let lastStage = 0;
  let heroCompleteSent = false;

  const remapTable = (() => {
    const steps = 400;
    const values = [0];
    let total = 0;
    for (let index = 1; index <= steps; index += 1) {
      const point = index / steps;
      let resistance = 1;
      DWELL_CENTERS.forEach((center) => {
        const distance = Math.abs(point - center);
        if (distance < DWELL_WIDTH) resistance += DWELL_PEAK * (1 - distance / DWELL_WIDTH);
      });
      total += 1 / resistance;
      values.push(total);
    }
    return values.map((value) => value / total);
  })();

  function remapProgress(value) {
    const scaled = Math.max(0, Math.min(1, value)) * (remapTable.length - 1);
    const lower = Math.floor(scaled);
    const upper = Math.min(remapTable.length - 1, lower + 1);
    const fraction = scaled - lower;
    return remapTable[lower] + (remapTable[upper] - remapTable[lower]) * fraction;
  }

  function framePath(index) {
    const directory = mobileSequence ? "mobile" : "desktop";
    return `/frames/${directory}/frame-${String(index + 1).padStart(4, "0")}.webp`;
  }

  function updateLoader() {
    const percent = Math.round((settledCount / FRAME_COUNT) * 100);
    canvas.dataset.loadedFrames = String(loadedCount);
    loaderProgress.style.transform = `scaleX(${percent / 100})`;
    loaderCount.textContent = `${Math.floor(percent / 10) * 10}%`;
    if (settledCount === FRAME_COUNT || reducedSequence) loader.classList.add("loaded");
  }

  function nearestLoadedFrame(index) {
    const rounded = Math.max(0, Math.min(FRAME_COUNT - 1, Math.round(index)));
    if (frames[rounded]) return rounded;
    for (let distance = 1; distance < FRAME_COUNT; distance += 1) {
      const before = rounded - distance;
      const after = rounded + distance;
      if (before >= 0 && frames[before]) return before;
      if (after < FRAME_COUNT && frames[after]) return after;
    }
    return -1;
  }

  function sizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = Math.max(1, Math.round(rect.width * ratio));
    const height = Math.max(1, Math.round(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function drawFrame(index) {
    const nearest = nearestLoadedFrame(index);
    if (nearest < 0) return;
    const image = frames[nearest];
    canvas.dataset.frame = String(nearest + 1);
    sizeCanvas();
    const scale = Math.max(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    media.classList.add("canvas-ready");
  }

  function animateSequence() {
    raf = 0;
    if (document.hidden || reducedSequence) return;
    const delta = targetFrame - currentFrame;
    currentFrame = Math.abs(delta) < .025 ? targetFrame : currentFrame + delta * LERP_FACTOR;
    drawFrame(currentFrame);
    if (Math.abs(targetFrame - currentFrame) >= .025) raf = requestAnimationFrame(animateSequence);
  }

  function requestSequenceDraw() {
    if (!raf && !document.hidden && !reducedSequence) raf = requestAnimationFrame(animateSequence);
  }

  function loadFrame(index, version) {
    if (frames[index]) return Promise.resolve();
    return new Promise((resolve) => {
      const image = new Image();
      image.decoding = "async";
      image.onload = async () => {
        try { await image.decode(); } catch { /* decoded by onload */ }
        if (version !== sequenceVersion) return resolve();
        frames[index] = image;
        loadedCount += 1;
        settledCount += 1;
        updateLoader();
        drawFrame(reducedSequence ? 0 : currentFrame);
        resolve();
      };
      image.onerror = () => { if (version === sequenceVersion) { settledCount += 1; updateLoader(); } resolve(); };
      image.src = framePath(index);
    });
  }

  async function loadSequence() {
    const version = ++sequenceVersion;
    canvas.dataset.sequence = mobileSequence ? "mobile" : "desktop";
    frames = new Array(FRAME_COUNT);
    loadedCount = 0;
    settledCount = 0;
    loader.classList.remove("loaded");
    updateLoader();
    await loadFrame(0, version);
    if (version !== sequenceVersion || reducedSequence) return;
    const critical = [15, 30, 45, 59];
    await Promise.all(critical.map((index) => loadFrame(index, version)));
    const remaining = Array.from({ length: FRAME_COUNT }, (_, index) => index).filter((index) => index !== 0 && !critical.includes(index));
    for (let offset = 0; offset < remaining.length && version === sequenceVersion; offset += 6) {
      await Promise.all(remaining.slice(offset, offset + 6).map((index) => loadFrame(index, version)));
    }
  }

  function calculateProgress() {
    const rect = hero.getBoundingClientRect();
    const range = Math.max(1, hero.offsetHeight - innerHeight);
    const rawProgress = Math.max(0, Math.min(1, -rect.top / range));
    progress = remapProgress(rawProgress);
    progressBar.style.transform = `scaleY(${progress})`;
    const stage = Math.min(3, Math.floor(progress * 3.999));
    if (stage !== lastStage) {
      messages.forEach((item, index) => item.classList.toggle("active", index === stage));
      lastStage = stage;
    }
    targetFrame = reducedSequence ? 0 : progress * (FRAME_COUNT - 1);
    requestSequenceDraw();
    if (progress > .98 && !heroCompleteSent) { heroCompleteSent = true; track("hero_completion"); }
  }
  reducedMotion.addEventListener?.("change", () => location.reload());
  let scrollTick = false;
  function requestHeroUpdate() { if (scrollTick) return; scrollTick = true; requestAnimationFrame(() => { calculateProgress(); scrollTick = false; }); }
  addEventListener("scroll", requestHeroUpdate, { passive: true });
  addEventListener("resize", () => {
    const nextMobile = matchMedia("(max-width: 760px)").matches;
    if (nextMobile !== mobileSequence) { mobileSequence = nextMobile; loadSequence(); }
    drawFrame(currentFrame);
    requestHeroUpdate();
  }, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { drawFrame(currentFrame); requestSequenceDraw(); } });
  loadSequence();
  calculateProgress();

  const revealObserver = reducedMotion.matches ? null : new IntersectionObserver((entries) => {
    entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add("visible"); revealObserver.unobserve(entry.target); } });
  }, { threshold: .12 });
  document.querySelectorAll(".reveal").forEach((el) => revealObserver ? revealObserver.observe(el) : el.classList.add("visible"));

  const form = document.querySelector("[data-lead-form]");
  const status = form.querySelector("[data-form-status]");
  let formStarted = false;
  form.addEventListener("input", () => { if (!formStarted) { formStarted = true; track("form_start"); } }, { once: true });

  function clearErrors() {
    form.querySelectorAll(".field-error").forEach((el) => el.remove());
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    status.textContent = ""; status.className = "form-status";
  }
  function validateForm() {
    clearErrors();
    const invalid = [...form.elements].filter((field) => field.willValidate && !field.checkValidity());
    invalid.forEach((field, index) => {
      field.setAttribute("aria-invalid", "true");
      const error = document.createElement("small"); error.className = "field-error"; error.id = `error-${field.name}`;
      error.textContent = field.validity.typeMismatch ? "Enter a valid work email." : field.type === "checkbox" ? "Consent is required to submit." : "This field is required.";
      field.setAttribute("aria-describedby", error.id); field.closest("label").append(error);
      if (index === 0) field.focus();
    });
    if (invalid.length) { status.textContent = `Please review ${invalid.length} required field${invalid.length > 1 ? "s" : ""}.`; track("form_validation_error", { count: invalid.length }); }
    return !invalid.length;
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateForm()) return;
    const endpoint = config.formEndpoint || "/api/assessment";
    const button = form.querySelector("button[type=submit]"); const original = button.querySelector("span").textContent;
    button.disabled = true; button.querySelector("span").textContent = "Sending…"; status.textContent = "Submitting your request securely…";
    const payload = Object.fromEntries(new FormData(form)); payload.consent = Boolean(payload.consent); payload.source = "aipmlab-website";
    try {
      const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error("Submission endpoint unavailable");
      form.reset(); status.className = "form-status success"; status.textContent = "Thank you. Your assessment request has been received and will be reviewed."; track("form_submission_success");
    } catch {
      status.className = "form-status"; status.innerHTML = 'The secure form connection is not active yet. Please email <a href="mailto:trigosatconsulting@gmail.com">trigosatconsulting@gmail.com</a>.'; track("form_submission_failure");
    } finally { button.disabled = false; button.querySelector("span").textContent = original; }
  });
})();
