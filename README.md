# TELECOOP POS 2 — Mobile Payment Portal

A mobile-first, zero-build **Dark Mode** static POS web application connected to **Google Sheets** via **Google Apps Script (GAS)** for **TELECOOP SLNE**.

---

## Features

- **3.5-Second Animated Loading Screen** on launch
- **4-Digit Cashier PIN Pad** (default PIN `0000`, stored and verified in `gas/Code.gs`)
- **Member Search** by `Account Number` or `Fullname` from `DATABASE_RAW`
  - Strictly searches **`Active`**, **`Inactive`**, and **`Caste`** only (`Free` and `Yearly` are excluded on both backend and frontend)
  - Auto-fills `Account Number`, `Status`, `Due Date` (`AKINSE` → `15th`, `ATRENTA` → `30th`), `Membership Level`, `Server`, and editable `Amount`
- **Duplicate Prevention**:
  - Checks all channels via `PAYMENTS` (`POS1_Receipts` + `POS2_Receipts` + `GCASH`) for years `2026–2028`
  - Custom Month bottom-sheet disables already-paid months with a green **`Paid`** pill
  - Re-checked server-side under `LockService`
- **Backend Processing (`POS2_Receipts`)**:
  - Auto-increments `Receipt No.` (`max + 1`) under `LockService`
  - Records exact `Timestamp` (`Date`), `Mode of Payment = CASH`, blank `Reference Number` / `Misc` / `Additional Fee`, `Useremail = evangelinelagasca17@gmail.com`
  - Computes `Remarks` (`Delayed`, `Advanced`, or blank) using the strict window rule around the selected Month & Year due date
- **Downloadable & Auto-Archived Acknowledgement Receipt (PNG)**:
  - Thermal-receipt modal preview + 2× HiDPI PNG download (`<ReceiptNo> - <AccountNo> - <Fullname> - <Month> <Year>.png`)
  - **Automatic Google Drive Backup**: every submitted receipt image is automatically uploaded to `Receipts / <Year> / <Month>` inside folder `1Ex05wNn1JUTd1iXpyw5dOTSNbLLYjtxj` even if the cashier does not tap Download

---

## 1. Deploy Google Apps Script (`gas/Code.gs`)

1. Sign into Google as **`telecoop.sl@gmail.com`** (the owner/editor of both spreadsheets).
2. Open [script.google.com](https://script.google.com) and click **New project**.
3. Replace the default code in `Code.gs` with the full contents of [`gas/Code.gs`](gas/Code.gs).
4. *(Optional)* Update `CASHIER_PIN` or `CASHIER_EMAIL` at the top of `Code.gs`:
   ```javascript
   var CASHIER_PIN = '0000';
   var CASHIER_EMAIL = 'evangelinelagasca17@gmail.com';
   ```
5. Click **Deploy → New deployment**:
   - **Select type**: `Web app`
   - **Description**: `TELECOOP POS 2 API`
   - **Execute as**: `Me (telecoop.sl@gmail.com)`
   - **Who has access**: `Anyone`
6. Authorize the **Google Sheets and Google Drive** permissions when prompted (`DriveApp` + `SpreadsheetApp`), then copy the generated **Web app URL** (`https://script.google.com/macros/s/.../exec`).

> **Note:** Whenever you edit `Code.gs` later (such as changing `CASHIER_PIN`), choose **Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy** so the live Web App URL receives your update.

---

## 2. Connect the Frontend (`config.js`)

Open [`config.js`](config.js) and paste your Web App URL:

```javascript
window.APP_CONFIG = {
  GAS_WEB_APP_URL: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
  SPLASH_DURATION_MS: 3500,
  YEARS: [2026, 2027, 2028],
  ...
};
```

> When `GAS_WEB_APP_URL` is blank `''`, the app automatically runs in **Demo Mode** with sample TELECOOP records so you can preview or test the UI without connecting to live sheets.

---

## 3. Host the Website

Because there is **no build step**, you can host this folder directly on any static host:
- **Vercel**: `vercel --prod` (or drag-and-drop / Git repo)
- **Netlify / Cloudflare Pages / GitHub Pages**: point to the root folder containing `index.html`

---

## 4. Local Testing

Run the unit tests (requires Node.js):

```bash
node --test tests/logic.test.js
```

Preview locally with any static HTTP server:

```bash
python -m http.server 4173
```

Then open `http://localhost:4173` in a mobile browser or DevTools mobile emulator (`390×844`).
