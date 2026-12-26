# BurkaDeveloper (`burkadeveloper.tech`)

Minimal, interactive static website for **BurkaDeveloper** — a privacy-preserving AI coding and real-time code-veiling platform.

## Highlights

- **Gallery Aesthetic:** `#F8F8F8` canvas, `#FFFFFF` cards, `#222222` ink & floating pill dock, dashed dividers, `Inter` typography, and crisp accent badges (`#FA5D29`, `#C8F382`, `#FFF083`, `#9EE7D8`).
- **Interactive Features:**
  - Live client-side Code-Veiling Sandbox (`Split` / `Raw` / `Veiled` views, `Fintech` / `Healthcare` / `Logic` presets, policy selector, local token vault table, and roundtrip restore).
  - Live `Ctrl/Cmd+K` Command Palette search dialog.
  - Filterable 6-module gallery grid with interactive detail modal.
  - Monthly / Annual pricing toggle, expandable FAQ accordion, and accessible waitlist forms.
- **Pages:** `index.html`, `docs.html`, `security.html`, `privacy.html`, `terms.html`.

## Preview Locally

```powershell
python -m http.server 8000 --directory .
```

## Wire Waitlist Backend

Set `WAITLIST_ENDPOINT` in `js/main.js` (line 8) to a Formspree, Web3Forms, or Cloudflare Worker endpoint. While empty, submissions save locally and show a pre-filled `mailto:hello@burkadeveloper.tech` link.
