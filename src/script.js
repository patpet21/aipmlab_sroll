(() => {
  "use strict";

  const config = window.AIPMLAB_CONFIG || {};
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const saveData = navigator.connection?.saveData;
  const lowMemory = navigator.deviceMemory && navigator.deviceMemory < 4;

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
  const video = hero.querySelector("[data-hero-video]");
  const fallback = [...hero.querySelectorAll("[data-fallback] img")];
  const messages = [...hero.querySelectorAll(".stage-messages p")];
  const progressBar = hero.querySelector("[data-progress]");
  let progress = 0;
  let targetTime = 0;
  let currentTime = 0;
  let raf = 0;
  let lastStage = 0;
  let heroCompleteSent = false;
  let videoReady = false;
  let fallbackMode = reducedMotion.matches || saveData || lowMemory;

  function calculateProgress() {
    const rect = hero.getBoundingClientRect();
    const range = Math.max(1, hero.offsetHeight - innerHeight);
    progress = Math.max(0, Math.min(1, -rect.top / range));
    media.classList.toggle("at-start", progress < .012);
    progressBar.style.transform = `scaleY(${progress})`;
    const stage = Math.min(3, Math.floor(progress * 3.999));
    if (stage !== lastStage) {
      messages.forEach((item, index) => item.classList.toggle("active", index === stage));
      lastStage = stage;
    }
    if (fallbackMode) updateFallback(progress);
    else if (videoReady) {
      targetTime = progress * Math.max(0, video.duration - 0.04);
      if (!raf) raf = requestAnimationFrame(syncVideo);
    }
    if (progress > .98 && !heroCompleteSent) { heroCompleteSent = true; track("hero_completion"); }
  }

  function syncVideo() {
    raf = 0;
    if (!videoReady || fallbackMode) return;
    const delta = targetTime - currentTime;
    currentTime += delta * (Math.abs(delta) > .6 ? .24 : .13);
    if (Math.abs(delta) < .018) currentTime = targetTime;
    try { if (Math.abs(video.currentTime - currentTime) > .016) video.currentTime = currentTime; }
    catch { activateFallback(); return; }
    if (Math.abs(targetTime - currentTime) > .018) raf = requestAnimationFrame(syncVideo);
  }

  function updateFallback(value) {
    const scaled = value * 3;
    fallback.forEach((image, index) => {
      const opacity = Math.max(0, Math.min(1, 1 - Math.abs(scaled - index)));
      image.style.opacity = opacity;
      image.style.transform = `scale(${1.01 + opacity * .012})`;
    });
  }

  function activateFallback() {
    fallbackMode = true; videoReady = false; media.classList.add("use-fallback"); media.classList.remove("video-ready");
    if (raf) cancelAnimationFrame(raf); raf = 0; updateFallback(progress);
  }

  if (fallbackMode) activateFallback();
  else {
    video.pause();
    video.addEventListener("loadedmetadata", () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return activateFallback();
      videoReady = true; currentTime = 0; targetTime = 0; video.currentTime = .001; media.classList.add("video-ready", "at-start"); calculateProgress();
    }, { once: true });
    video.addEventListener("error", activateFallback, { once: true });
    setTimeout(() => { if (!videoReady) activateFallback(); }, 7000);
  }
  reducedMotion.addEventListener?.("change", () => location.reload());
  let scrollTick = false;
  function requestHeroUpdate() { if (scrollTick) return; scrollTick = true; requestAnimationFrame(() => { calculateProgress(); scrollTick = false; }); }
  addEventListener("scroll", requestHeroUpdate, { passive: true });
  addEventListener("resize", requestHeroUpdate, { passive: true });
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
