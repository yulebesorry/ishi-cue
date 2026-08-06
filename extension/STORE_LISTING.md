# Chrome Web Store — Listing Kit

Everything you need to paste into the developer dashboard for
**ISHI Q — Colorblind Filter & Vision Assist**. Copy each block into the
matching field.

---

## 1. Product identity

- **Item name:** `ISHI Q — Colorblind Filter & Vision Assist`
- **Category:** Accessibility
- **Language:** English
- **Summary** (≤132 chars):
  `Recolor any website for your color vision. Tuned to your type, severity & strength. 100% on-device — no data collected.`

---

## 2. Detailed description (paste into "Description")

```
See color your way. ISHI Q — Colorblind Filter & Vision Assist recolors every website to suit your color vision, so colors that used to blend together pull apart.

Unlike simulators that just show designers what colorblindness looks like, ISHI Q works FOR you — it corrects real pages as you browse.

WHY ISHI Q
• Tuned to you — set your vision type (protan, deutan, tritan, or monochromacy), severity, and correction strength.
• Clinically grounded — uses the Machado et al. (2009) color-vision model, applied in linear light for accurate results.
• Truly private — everything runs in your browser. No account, no tracking, no data collected. Ever.
• Per-site control — switch the filter off on color-critical sites (photo editing, proofing) in one click.
• Works everywhere — applies to every tab and frame, the moment a page loads.

PART OF THE ISHI Q TOOLKIT
Pair it with the free ISHI Q web app (ishicue.netlify.app) to screen your color vision, correct individual images with the Vision Lens, and build colorblind-safe palettes.

HOW TO USE
1. Pin the extension and click its icon.
2. Set your vision type, severity, and strength — or run Calibrate in the ISHI Q app and copy your profile across.
3. Browse. Every page is recolored for your eyes.

ISHI Q adjusts how colors look; it is an accessibility aid, not a medical device. If your color vision has changed recently, please see an eye-care professional.

Open source — inspect exactly what it does: github.com/yulebesorry/ishi-cue
```

---

## 3. Privacy tab (this is where most first-time submissions get held up)

**Single purpose** (paste):
```
ISHI Q recolors the web page the user is viewing, inside the browser, to correct for their color-vision deficiency (colorblindness) — making colors that are otherwise confusable easier to tell apart.
```

**Permission justifications** — paste one per permission:

- **Host permissions** (`http://*/*`, `https://*/*`):
```
The extension's single purpose is to recolor whatever page the user is viewing so colors are easier to distinguish. Applying the color-vision correction therefore requires access to the pages the user visits. Page content is used only to render the local visual filter; it is never read for any other purpose, stored, or transmitted anywhere. Users can disable the filter per site from the popup.
```

- **storage**:
```
Stores the user's own settings — vision type, severity, correction strength, on/off state, and the list of sites they've disabled the filter on — so they persist across sessions. No browsing data is stored.
```

- **scripting**:
```
Used once on install/update to inject the recoloring content script into tabs that are already open, so the correction takes effect immediately without the user having to reload each tab manually.
```

- **activeTab**:
```
Lets the popup read the current tab's hostname so the user can turn the filter off for the specific site they're on. No history or cross-tab data is accessed.
```

**Remote code:** No — all code is packaged in the extension; nothing is fetched and executed at runtime.

**Data usage — declare "does not collect user data", then check all three certifications** (they're all true because nothing is collected):
- I do not sell or transfer user data to third parties, outside of approved use cases.
- I do not use or transfer user data for purposes unrelated to the item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

**Privacy policy URL** (must be live before you submit):
```
https://ishicue.netlify.app/extension-privacy.html
```

---

## 4. Graphic assets

| Asset | Spec | Status |
|-------|------|--------|
| Store icon | 128×128 PNG | ✅ ships in `icons/icon128.png` (auto-read from manifest) |
| Screenshot(s) | 1280×800 PNG, 1–5 | ✅ three in `store-assets/` — upload in order: hero → controls → privacy |
| Small promo tile | 440×280 PNG | ✅ `store-assets/promo-tile-440x280.png` (optional — for featuring) |
| Marquee promo | 1400×560 PNG | ⬜ optional |

---

## 5. Publishing — step by step

### First, figure out where you actually stand
The extension you're "using now" is almost certainly **loaded unpacked** (via
`chrome://extensions` → Developer mode → Load unpacked). That is **local to your
machine only — it is NOT on the Web Store**, and loading unpacked never
publishes anything. To confirm:

1. Open the **Developer Dashboard**: https://chrome.google.com/webstore/devconsole
2. Sign in with the Google account you'd publish under.
   - If it prompts you to **register and pay a one-time $5 fee**, you don't have
     a developer account yet.
   - If you land on a dashboard, look for "ISHI Q" in the item list. A status of
     **Draft** / **Unlisted** means you uploaded it before but it isn't public;
     **Published** means it's live.

### Then publish
1. **Register** the developer account and pay the one-time **$5** fee (if you
   haven't).
2. **Package**: upload `ishi-q-extension-v1.0.0.zip` (generated in the project
   root). Re-zip after any code change.
3. Dashboard → **New item** → upload the zip.
4. Fill **Store listing** from sections 1–2 above (name, summary, description,
   category = Accessibility, language = English).
5. Upload **graphic assets** (section 4) — at least one screenshot is required.
6. Fill the **Privacy** tab from section 3 (single purpose, the four permission
   justifications, remote code = No, data collection = none + all three
   certifications, privacy-policy URL).
7. **Save draft**, then **Submit for review**. Reviews usually take a few days;
   the broad host permission can make it longer, but the justification above is
   exactly what reviewers look for.
8. Set **Visibility → Public** when it passes.

### Notes
- Bump the manifest `version` on every future update, or the store rejects it.
- If you change the color math in `content.js`, mirror it in the app's
  `src/cvd.ts` (and vice-versa) so the extension and app stay in sync.
