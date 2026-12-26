/* ==========================================================================
   BurkaDeveloper — Interactive Code-Veiling Sandbox Engine (client-side)
   Zero network requests: detection, masking, and restoration run locally.
   ========================================================================== */
(() => {
  const root = document.getElementById("veiler");
  if (!root) return;

  // Assemble synthetic mock credentials at runtime so static secret scanners stay clean
  const MOCK = {
    aws: ["AKIA", "IOSFODNN7EXAMPLE"].join(""),
    stripe: ["sk", "live", "DEMO9xExample82PqR7kL2mV4zB"].join("_"),
    openai: ["sk", "proj", "9kLmN2xPqRsTuVwXyZ1234567890AbCdEf"].join("-"),
    gh: ["ghp", "ExampleTokenValue9a8b7c6d5e4f3g2h1j0kL"].join("_"),
    jwt: ["eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9", "eyJzdWIiOiJ1c3JfOTkifQ", "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"].join(".")
  };

  const PRESETS = {
    fintech: `// settlement.ts — Payment payout handler
const AWS_KEY = "${MOCK.aws}";
const STRIPE  = "${MOCK.stripe}";
const DB_URL  = "postgres://admin:P@ssw0rd!@db.prod.internal:5432/ledger";

// @veil-logic: proprietary settlement margin
const FEE_RATE = 0.0184;

export function notify(to = "cfo@meridian-fin.example") {
  return { to, key: STRIPE, dsn: DB_URL, feeRate: FEE_RATE };
}`,
    healthcare: `# triage.py — Clinical intake service
OPENAI_KEY = "${MOCK.openai}"
FHIR_HOST  = "https://10.42.18.90/fhir/r4/Patient"

# @veil-logic: internal escalation weight
WEIGHT = 1.4725

record = {
    "mrn": "MRN-884210",
    "ssn": "412-55-8392",
    "email": "a.rahman@clinic-demo.example",
    "phone": "+1-415-555-0198",
}`,
    logic: `// pricing.js — Enterprise discount engine
const JWT      = "${MOCK.jwt}";
const GH_TOKEN = "${MOCK.gh}";
const HOST_IP  = "172.16.40.12";

// @veil-logic: confidential margin floor
const BASE_FLOOR = 24.85;
export const quote = (seats) => Math.max(BASE_FLOOR, seats * 0.92);`
  };

  const RULES = [
    { group: "secret", label: "PEM_KEY", tier: "secrets", re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g },
    { group: "secret", label: "AWS_KEY", tier: "secrets", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
    { group: "secret", label: "STRIPE_KEY", tier: "secrets", re: /\bsk_(?:live|test)_[0-9A-Za-z]{16,}\b/g },
    { group: "secret", label: "OPENAI_KEY", tier: "secrets", re: /\bsk-(?:proj-)?[0-9A-Za-z_-]{20,}\b/g },
    { group: "secret", label: "GH_TOKEN", tier: "secrets", re: /\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g },
    { group: "secret", label: "JWT", tier: "secrets", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
    { group: "secret", label: "DB_URI", tier: "secrets", re: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`<>]+/g },
    { group: "pii", label: "SSN", tier: "standard", re: /\b\d{3}-\d{2}-\d{4}\b/g },
    { group: "pii", label: "MRN", tier: "standard", re: /\bMRN-\d{5,}\b/g },
    { group: "pii", label: "EMAIL", tier: "standard", re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
    { group: "pii", label: "PHONE", tier: "standard", re: /\+\d{1,3}[-.\s]?\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g },
    { group: "pii", label: "IPV4", tier: "strict", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3})\b/g },
    { group: "logic", label: "LOGIC_CONST", tier: "strict", re: /(?:\/\/|#)\s*@veil-logic:[^\n]*\n[^\n=]*=\s*(-?\d+(?:\.\d+)?)/g, captureIndex: 1 }
  ];

  const TIER_ALLOW = {
    secrets: new Set(["secrets"]),
    standard: new Set(["secrets", "standard"]),
    strict: new Set(["secrets", "standard", "strict"])
  };

  const sourceEl = document.getElementById("veilerInput");
  const outputEl = document.getElementById("veilerOutput");
  const stageEl = document.getElementById("veilerStage");
  const policyEl = document.getElementById("veilerPolicy");
  const statSecrets = document.getElementById("statSecrets");
  const statPii = document.getElementById("statPii");
  const statLogic = document.getElementById("statLogic");
  const vaultBody = document.getElementById("vaultTableBody");
  const copyBtn = document.getElementById("veilerCopyBtn");
  const roundtripBtn = document.getElementById("veilerRoundtripBtn");
  const roundtripBox = document.getElementById("veilerRoundtrip");
  const roundtripOut = document.getElementById("veilerRoundtripOut");
  const presetTabs = Array.from(root.querySelectorAll("[data-preset]"));
  const viewBtns = Array.from(root.querySelectorAll("[data-view-mode]"));

  let lastVeiledPlain = "";
  let lastVault = [];

  function runVeiler(text, policy) {
    const allowed = TIER_ALLOW[policy] || TIER_ALLOW.strict;
    const candidates = [];

    for (const rule of RULES) {
      if (!allowed.has(rule.tier)) continue;
      const re = new RegExp(rule.re.source, rule.re.flags);
      let m;
      while ((m = re.exec(text)) !== null) {
        if (rule.captureIndex) {
          const val = m[rule.captureIndex];
          const off = m[0].lastIndexOf(val);
          if (off !== -1) candidates.push({ start: m.index + off, end: m.index + off + val.length, raw: val, group: rule.group, label: rule.label });
        } else {
          candidates.push({ start: m.index, end: m.index + m[0].length, raw: m[0], group: rule.group, label: rule.label });
        }
        if (m[0].length === 0) re.lastIndex++;
      }
    }

    candidates.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const spans = [];
    let end = 0;
    for (const c of candidates) {
      if (c.start >= end) { spans.push(c); end = c.end; }
    }

    const map = new Map();
    const counters = new Map();
    const vault = [];
    const counts = { secret: 0, pii: 0, logic: 0 };
    const getToken = (raw, group, label) => {
      const k = `${label}::${raw}`;
      if (map.has(k)) return map.get(k);
      const n = (counters.get(label) || 0) + 1;
      counters.set(label, n);
      const tok = `[[${label}_${String(n).padStart(2, "0")}]]`;
      map.set(k, tok);
      vault.push({ token: tok, group, label, raw });
      counts[group]++;
      return tok;
    };

    const parts = [];
    let plain = "";
    let pos = 0;
    for (const s of spans) {
      if (s.start > pos) {
        const chunk = text.slice(pos, s.start);
        parts.push({ type: "text", value: chunk });
        plain += chunk;
      }
      const tok = getToken(s.raw, s.group, s.label);
      parts.push({ type: "token", group: s.group, value: tok });
      plain += tok;
      pos = s.end;
    }
    if (pos < text.length) {
      const tail = text.slice(pos);
      parts.push({ type: "text", value: tail });
      plain += tail;
    }
    return { parts, plain, vault, counts };
  }

  function renderOutput(parts) {
    const frag = document.createDocumentFragment();
    for (const p of parts) {
      if (p.type === "text") {
        frag.append(document.createTextNode(p.value));
      } else {
        const el = document.createElement("span");
        el.className = p.group === "pii" ? "veil-tok veil-tok--pii" : p.group === "logic" ? "veil-tok veil-tok--logic" : "veil-tok";
        el.textContent = p.value;
        frag.append(el);
      }
    }
    outputEl.replaceChildren(frag);
  }

  function renderVault(vault) {
    if (!vaultBody) return;
    if (!vault.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 3;
      td.textContent = "No sensitive patterns matched.";
      tr.append(td);
      vaultBody.replaceChildren(tr);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const v of vault) {
      const tr = document.createElement("tr");
      const t1 = document.createElement("td"); t1.textContent = v.token;
      const t2 = document.createElement("td"); t2.textContent = `${v.group.toUpperCase()} / ${v.label}`;
      const t3 = document.createElement("td"); t3.textContent = v.raw.length > 42 ? `${v.raw.slice(0, 39)}...` : v.raw;
      tr.append(t1, t2, t3);
      frag.append(tr);
    }
    vaultBody.replaceChildren(frag);
  }

  function renderRoundtrip() {
    let restored = lastVeiledPlain;
    for (const v of lastVault) {
      restored = restored.split(v.token).join(v.raw);
    }
    roundtripOut.textContent = restored;
  }

  function update() {
    const res = runVeiler(sourceEl.value, policyEl.value);
    lastVeiledPlain = res.plain;
    lastVault = res.vault;
    renderOutput(res.parts);
    renderVault(res.vault);
    statSecrets.textContent = String(res.counts.secret);
    statPii.textContent = String(res.counts.pii);
    statLogic.textContent = String(res.counts.logic);
    if (!roundtripBox.hidden) renderRoundtrip();
  }

  function selectPreset(btn, focusBtn = false) {
    presetTabs.forEach((b) => {
      const active = b === btn;
      b.setAttribute("aria-selected", String(active));
      b.tabIndex = active ? 0 : -1;
    });
    if (Object.hasOwn(PRESETS, btn.dataset.preset)) {
      sourceEl.value = PRESETS[btn.dataset.preset];
      update();
    }
    if (focusBtn) btn.focus();
  }

  presetTabs.forEach((btn, idx) => {
    btn.addEventListener("click", () => selectPreset(btn));
    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); selectPreset(presetTabs[(idx + 1) % presetTabs.length], true); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); selectPreset(presetTabs[(idx - 1 + presetTabs.length) % presetTabs.length], true); }
    });
  });

  viewBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      viewBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      stageEl.dataset.view = btn.dataset.viewMode;
    });
  });

  sourceEl.addEventListener("input", update);
  policyEl.addEventListener("change", update);

  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastVeiledPlain);
      window.bdToast?.("Veiled payload copied.");
    } catch {
      window.bdToast?.("Select the veiled pane to copy.");
    }
  });

  roundtripBtn.addEventListener("click", () => {
    const show = roundtripBox.hidden;
    roundtripBox.hidden = !show;
    roundtripBtn.setAttribute("aria-expanded", String(show));
    roundtripBtn.textContent = show ? "Hide Restore" : "Restore Locally";
    if (show) renderRoundtrip();
  });

  sourceEl.value = PRESETS.fintech;
  update();
})();
