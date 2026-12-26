/* ==========================================================================
   BurkaDeveloper — Minimal Interactive UI (Zero Dependencies)
   Handles command palette, module gallery filter + detail modal, pricing
   toggle, FAQ accordion, floating dock active states, and waitlist forms.
   ========================================================================== */
(() => {
  document.documentElement.classList.add("has-js");

  const WAITLIST_ENDPOINT = ""; // Set Formspree/Worker URL to enable live POST
  const CONTACT_EMAIL = "hello@burkadeveloper.tech";

  const MODULE_SPECS = {
    gateway: {
      badge: "BETA",
      title: "Code-Veiling Gateway",
      summary: "Drop-in reverse proxy that tokenizes prompts, diffs, and tool calls before inference.",
      points: ["OpenAI-compatible REST / streaming endpoint", "Runs on Amazon ECS (Fargate) or self-hosted container", "Zero retention on plaintext secrets"],
      snippet: `baseURL: process.env.BURKA_GATEWAY_URL\nmodel: "burka-code-private"`
    },
    ide: {
      badge: "IDE",
      title: "VS Code Agent Guard",
      summary: "Real-time inline masking badges and deterministic local restoration inside the editor.",
      points: ["Local-only ephemeral token vault", "Repository .veilrc.json policy rules", "One-click diff re-hydration"],
      snippet: `// @veil-logic: proprietary factor\nconst FEE_RATE = 0.0184;`
    },
    slm: {
      badge: "GPU",
      title: "Private Code & Detection SLMs",
      summary: "Open-weights models fine-tuned for high-recall PII/secret detection and secure patching.",
      points: ["Trained with NVIDIA NeMo on dedicated GPUs", "Hosted on EC2 G5/G6 & Amazon SageMaker", "No cross-tenant model training"],
      snippet: `stack: ["NVIDIA NeMo", "Open-Weights Code LLM", "SLM"]`
    },
    router: {
      badge: "ROADMAP",
      title: "Multi-Model Policy Router",
      summary: "Route strict repositories to VPC GPUs or cleared payloads to Amazon Bedrock.",
      points: ["Per-repo routing & fallback policies", "Redacted metadata telemetry in RDS", "RBAC controls for engineering teams"],
      snippet: `"routing": { "defaultTarget": "private-gpu-vpc" }`
    },
    cicd: {
      badge: "CI/CD",
      title: "PR Security Audit Hooks",
      summary: "Block secret leaks and audit AI-generated patches automatically before merge.",
      points: ["GitHub Actions & SARIF export", "Flags exposed keys & risky patterns", "Zero source stored in audit logs"],
      snippet: `uses: burkadeveloper/veil-audit@beta`
    },
    vpc: {
      badge: "VPC",
      title: "NVIDIA NIM VPC Deploy",
      summary: "TensorRT-LLM optimized pipelines packaged as private microservices inside your cloud VPC.",
      points: ["Zero outbound source-code egress", "Low-latency quantized GPU serving", "Designed for fintech & healthcare teams"],
      snippet: `runtime: "TensorRT-LLM / NVIDIA NIM"`
    }
  };

  /* ---------- Toast & Live Announcer ---------- */
  const toastEl = document.getElementById("toast");
  const announcer = document.createElement("div");
  announcer.setAttribute("aria-live", "polite");
  announcer.classList.add("visually-hidden");
  document.body.append(announcer);

  let toastTimer;
  function showToast(msg) {
    if (toastEl) {
      toastEl.textContent = msg;
      toastEl.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2800);
    }
    announcer.textContent = msg;
  }
  window.bdToast = showToast;

  /* ---------- Light-Dismiss Fallback for <dialog closedby="any"> ---------- */
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const d of document.querySelectorAll('dialog[closedby="any"]')) {
      let downOut = false;
      d.addEventListener("pointerdown", (e) => { downOut = outside(e, d); });
      d.addEventListener("pointerup", (e) => { if (downOut && outside(e, d)) d.close(); });
    }
  }

  document.querySelectorAll("dialog").forEach((d) => {
    d.addEventListener("close", () => { d.returnValue = ""; });
  });

  /* ---------- Reveal Observer ---------- */
  const reveals = document.querySelectorAll("[data-reveal]");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduced && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries, obs) => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); obs.unobserve(e.target); }
      }
    }, { threshold: 0.08 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  /* ---------- Floating Dock Active Section Highlight ---------- */
  const dockLinks = Array.from(document.querySelectorAll(".dock__links a[href^='#']"));
  if (dockLinks.length && "IntersectionObserver" in window) {
    const map = new Map(dockLinks.map((a) => [a.getAttribute("href").slice(1), a]));
    const secIO = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          dockLinks.forEach((l) => l.classList.remove("is-active"));
          map.get(e.target.id)?.classList.add("is-active");
        }
      }
    }, { rootMargin: "-35% 0px -55% 0px" });
    map.forEach((_, id) => {
      const el = document.getElementById(id);
      if (el) secIO.observe(el);
    });
  }

  /* ---------- Command Palette (⌘K / Search Bar) ---------- */
  const cmdDialog = document.getElementById("cmdDialog");
  const cmdInput = document.getElementById("cmdInput");
  const cmdItems = Array.from(document.querySelectorAll(".cmd-item"));
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-open-cmd]") && cmdDialog) {
      cmdDialog.showModal();
      cmdInput?.focus();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && cmdDialog) {
      e.preventDefault();
      if (cmdDialog.open) cmdDialog.close();
      else { cmdDialog.showModal(); cmdInput?.focus(); }
    }
  });
  cmdInput?.addEventListener("input", () => {
    const q = cmdInput.value.trim().toLowerCase();
    cmdItems.forEach((item) => {
      item.hidden = q && !item.textContent.toLowerCase().includes(q);
    });
  });
  cmdItems.forEach((item) => {
    item.addEventListener("click", () => { if (cmdDialog?.open) cmdDialog.close(); });
  });

  /* ---------- Module Gallery Filter & Detail Modal ---------- */
  const filterBtns = Array.from(document.querySelectorAll("[data-filter]"));
  const cards = Array.from(document.querySelectorAll(".gallery-grid .card"));
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const tag = btn.dataset.filter;
      filterBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      let visible = 0;
      cards.forEach((c) => {
        const show = tag === "all" || c.dataset.category === tag;
        c.hidden = !show;
        if (show) visible++;
      });
      announcer.textContent = `Showing ${visible} module${visible === 1 ? "" : "s"}.`;
    });
  });

  const moduleDialog = document.getElementById("moduleDialog");
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-module]");
    if (!trigger || !moduleDialog) return;
    const spec = MODULE_SPECS[trigger.dataset.module];
    if (!spec) return;
    document.getElementById("moduleBadge").textContent = spec.badge;
    document.getElementById("moduleTitle").textContent = spec.title;
    document.getElementById("moduleSummary").textContent = spec.summary;
    const ul = document.getElementById("modulePoints");
    ul.replaceChildren(...spec.points.map((pt) => {
      const li = document.createElement("li");
      li.textContent = pt;
      return li;
    }));
    document.getElementById("moduleSnippet").textContent = spec.snippet;
    moduleDialog.showModal();
  });

  /* ---------- Beta Modal Trigger ---------- */
  const betaDialog = document.getElementById("betaDialog");
  const modalTier = document.getElementById("modalTier");
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-open-beta]");
    if (!trigger || !betaDialog) return;
    if (moduleDialog?.open) moduleDialog.close();
    if (trigger.dataset.tier && modalTier) modalTier.value = trigger.dataset.tier;
    if (!betaDialog.open) betaDialog.showModal();
  });

  /* ---------- Pricing Toggle ---------- */
  const billingBtns = document.querySelectorAll("[data-billing]");
  const priceEls = document.querySelectorAll("[data-price-annual]");
  billingBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.billing;
      billingBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      priceEls.forEach((el) => {
        el.textContent = mode === "annual" ? el.dataset.priceAnnual : el.dataset.priceMonthly;
      });
    });
  });

  /* ---------- FAQ Expand / Collapse All ---------- */
  const toggleAll = document.querySelector("[data-toggle-all]");
  const faqList = document.getElementById("faq-accordion");
  if (toggleAll && faqList) {
    const sync = () => {
      const all = Array.from(faqList.querySelectorAll(":scope > details"));
      toggleAll.setAttribute("aria-expanded", String(all.every((d) => d.open)));
    };
    toggleAll.addEventListener("click", () => {
      const expand = toggleAll.getAttribute("aria-expanded") !== "true";
      faqList.querySelectorAll(":scope > details").forEach((d) => { d.open = expand; });
      sync();
    });
    faqList.addEventListener("toggle", sync, { capture: true });
    sync();
  }

  /* ---------- Copy Helpers ---------- */
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-copy-target]");
    if (!btn) return;
    const node = document.getElementById(btn.dataset.copyTarget);
    if (!node) return;
    try {
      await navigator.clipboard.writeText(node.textContent);
      showToast("Snippet copied.");
    } catch {
      showToast("Select the snippet to copy.");
    }
  });

  /* ---------- Accessible :user-invalid ARIA Sync ---------- */
  const supportsUI = CSS.supports?.("selector(:user-invalid)");
  const flagged = new WeakSet();
  const dirty = new WeakMap();

  const linkError = (el, shown) => {
    const errId = el.dataset.error;
    if (!errId) return;
    const ids = (el.getAttribute("aria-describedby") || "").split(/\s+/).filter((id) => id && id !== errId);
    if (shown) ids.push(errId);
    if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
    else el.removeAttribute("aria-describedby");
  };

  const syncAria = (el) => {
    if (!el.matches?.("input, select, textarea")) return;
    const invalid = supportsUI ? el.matches(":user-invalid") : el.classList.contains("user-invalid-fallback");
    if (invalid) {
      el.setAttribute("aria-invalid", "true");
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute("aria-invalid") !== "true") {
      el.setAttribute("aria-invalid", "false");
      linkError(el, false);
      flagged.delete(el);
    }
  };

  document.querySelectorAll("input, select, textarea").forEach(syncAria);
  if (supportsUI) {
    document.addEventListener("blur", (e) => syncAria(e.target), true);
    document.addEventListener("input", (e) => { if (e.target.hasAttribute("aria-invalid")) syncAria(e.target); });
    document.addEventListener("invalid", (e) => syncAria(e.target), true);
  } else {
    document.addEventListener("blur", (e) => {
      const el = e.target; if (!el.checkValidity) return;
      const st = dirty.get(el) || { i: false, b: false }; st.b = true; dirty.set(el, st);
      if (st.i) { el.classList.toggle("user-invalid-fallback", !el.validity.valid); el.classList.toggle("user-valid-fallback", el.validity.valid); syncAria(el); }
    }, true);
    document.addEventListener("input", (e) => {
      const el = e.target; if (!el.checkValidity) return;
      const st = dirty.get(el) || { i: false, b: false }; st.i = true; dirty.set(el, st);
      if (st.b) { el.classList.toggle("user-invalid-fallback", !el.validity.valid); el.classList.toggle("user-valid-fallback", el.validity.valid); syncAria(el); }
    });
    document.addEventListener("invalid", (e) => { e.target.classList.add("user-invalid-fallback"); syncAria(e.target); }, true);
  }

  /* ---------- Waitlist Form Submission ---------- */
  document.querySelectorAll("form[data-beta-form]").forEach((form) => {
    const statusBox = form.querySelector(".form-status");
    const submitBtn = form.querySelector('button[type="submit"]');
    if (!statusBox || !submitBtn) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const data = new FormData(form);
      if (data.get("website")) return;

      const email = String(data.get("email") || "").trim();
      const name = String(data.get("name") || "").trim();
      const tier = String(data.get("tier") || "Team").trim();
      const orig = submitBtn.textContent;
      submitBtn.disabled = true;
      submitBtn.textContent = "Saving...";

      let sent = false;
      if (WAITLIST_ENDPOINT) {
        try {
          const r = await fetch(WAITLIST_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ name, email, tier, submittedAt: new Date().toISOString() })
          });
          sent = r.ok;
        } catch { sent = false; }
      }

      if (sent) {
        statusBox.textContent = `Request sent for ${email} (${tier}).`;
        form.reset();
      } else {
        try {
          const list = JSON.parse(localStorage.getItem("bd_beta_requests") || "[]");
          list.push({ name, email, tier, submittedAt: new Date().toISOString() });
          localStorage.setItem("bd_beta_requests", JSON.stringify(list));
        } catch { /* ignore */ }
        const a = document.createElement("a");
        a.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(`BurkaDeveloper Beta — ${tier}`)}&body=${encodeURIComponent(`Name: ${name || "N/A"}\nEmail: ${email}\nPlan: ${tier}`)}`;
        a.textContent = `Email ${CONTACT_EMAIL}`;
        statusBox.replaceChildren(
          document.createTextNode(`Saved locally for ${email}. Connect a backend or `),
          a,
          document.createTextNode(" to finish.")
        );
      }

      statusBox.hidden = false;
      submitBtn.disabled = false;
      submitBtn.textContent = orig;
      announcer.textContent = statusBox.textContent;
    });
  });
})();
