# VastraFlow Retail — Mobile GST Billing, E-Invoice & Girvi App

**Designed & Developed by: SWAPNIL NEMA**  
**Contact:** nemaswapnil07@gmail.com  
**Release Date:** December 20, 2026

---

## Overview

**VastraFlow Retail** is a mobile-first, offline-ready retail billing, GST e-invoicing, inventory, udhari (credit ledger), and **Girvi** (collateral/pledge money lending) application built specifically for **single-owner small businesses and garment retailers**.

It runs smoothly on Android, iOS, and desktop browsers, installs directly to the home screen as a Progressive Web App (PWA) without store fees or security warnings over HTTPS, and generates crisp **PNG Image** and **PDF** invoices and Girvi receipts ready to share on WhatsApp.

---

## Key Features

### 1. Owner Dashboard (`Home`)
- At-a-glance live business KPIs:
  - **To Collect** (total customer udhari receivable)
  - **Girvi Lent** (total active pledged principal and count)
  - **Monthly & Today's Sales**
  - **Low Stock SKUs & To Pay** (supplier balance)
- Quick-action shortcuts for creating bills, recording payments, adding items, adding parties, opening Girvi, and viewing reports.
- Compact mobile-friendly layout with a thumb-zone bottom navigation bar (`Home`, `Bills`, `New Bill`, `Girvi`, `Parties`) and top-bar shortcuts (`Items`, `Reports`, `Settings`).

### 2. GST Billing & E-Invoicing (`Create Bill` & `Bills`)
- **Document Types:** Tax Invoice (GST), Bill of Supply (Non-GST), Estimate / Quotation, and Credit Note (Sales Return).
- **GST Calculation:** Automatic **CGST + SGST** (intra-state) or **IGST** (inter-state) based on Place of Supply vs. business state, with **Tax-Inclusive / Tax-Exclusive** toggle, item-level % discount, overall ₹ discount, additional charges (alteration/packing/delivery), round-off, and amount in Indian words.
- **E-Invoice Metadata:** Optional IRN fingerprint, Ack No., Ack Date, and signed QR code embedded directly on exported invoices.
- **Mobile Camera Barcode / QR Scanner:** Built with `html5-qrcode` supporting EAN-13, EAN-8, UPC-A, UPC-E, Code-128, Code-39, Code-93, ITF, and QR codes via the rear camera — includes continuous multi-item scan mode, manual barcode fallback, and 1-tap **"Add New Product with This Barcode"** if an item isn't in stock yet.
- **Quick-Add New Product Inside Billing:** Add a brand-new product directly inside the invoice screen — it saves to inventory and adds itself to the current bill automatically.
- **Quick-Add Party Inside Billing:** Create and select a new customer without leaving the invoice form.
- **Three Export Formats / Themes:**
  - **Classic GST** (A4 tax invoice)
  - **Modern A4** (clean styled invoice)
  - **80mm Thermal** (narrow counter receipt)
- **Image & PDF Export:** Pure HTML5 Canvas + `jsPDF` + `qrcode` rendering for **Send Image**, **Send PDF**, **Save PNG**, **Save PDF**, and **WhatsApp** sharing (with respectful Hindi message templates).
- **Full Bill Management:** Filter (`All`, `Due`, `Paid`, `Estimates`), search by invoice number/party/phone/IRN, mark unpaid bills as paid, and **delete bills** with safe two-tap inline confirmation.
  - Deleting a bill automatically reverses stock deductions (or return restorations), updates the party's udhari balance and total volume, removes linked daybook payment entries, and closes the preview if open.
- **Live Synced Previews:** Invoice previews stay synced in real time when payment status or shop settings change.

### 3. Parties & Udhari Ledger (`Parties`)
- Complete directory of **Customers** and **Suppliers** with GSTIN, phone, address, state, credit limit, and live balance.
- **Overdue Aging Breakdown:** Live totals for `To Collect`, `To Pay`, `Overdue 1–15d`, `Overdue 16–30d`, and `Overdue 30+d`.
- **Payment In / Out Recorder:** Record collections or supplier payouts (`UPI`, `Cash`, `Bank Transfer`, `Card`) with notes; automatically clears open customer invoices and logs Daybook entries.
- **Hindi WhatsApp Reminders:** One-tap `याद दिलाएं` button sending polite Hindi payment reminders with the pending amount and shop UPI ID.
- **Safe Deletion:** Remove any party using a two-tap inline confirmation (without breaking historical invoices).

### 4. Garment Stock & Inventory (`Items`)
- Tracks item name, SKU, barcode, category, brand, size, color, unit (`PCS`, `SET`, `MTR`, `BOX`), HSN code, GST rate (`0%`, `5%`, `12%`, `18%`), purchase price, sale price, MRP, live stock quantity, and low-stock alert threshold.
- Total stock value, low-stock SKU count, and total unit count cards.
- Low-stock filter toggle, search across name/SKU/barcode/size, quick stock adjustment (`-1` / `+5`), and safe two-tap item removal.
- Automatic stock deduction on billing and restoration on returns or bill deletion.

### 5. Girvi / Collateral Money Lending (`Girvi`)
- Dedicated module for lending money against pledged collateral (Gold Jewellery, Silver Jewellery, Mobile/Electronics, Watch/Accessories, Vehicle/Papers, Utensils/Metal, Other).
- **Ultra-Fast & Fully Optional Entry:** Only the **Principal Loan Amount** is required to save — borrower name, guardian name, phone, address, ID proof, witness, item details, weight, purity, locker/packet no., borrower photo, item photos, fingerprint, thumb imprint, and signature are all optional.
- **Mobile Camera Capture:**
  - Borrower photo capture (compressed automatically for fast local storage)
  - Up to **3 pledged item photographs**
  - Optional ink thumbprint photo capture
- **Mobile Fingerprint & Signature Proof:**
  - **Mobile Fingerprint Sensor** verification via WebAuthn platform authenticator (records a verified status badge, timestamp, and reference ID — mobile browsers do not expose raw fingerprint image pixels for OS privacy)
  - Optional **Touch Pad** for thumb marks or **Borrower Signature** (plus photo upload option)
- **Live Interest Calculator:** Automatic pro-rata monthly interest calculation showing elapsed days/months, accrued interest, interest paid so far, net interest due, remaining principal, total payable today, and overdue flagging.
- **Repayments & Release (Chhudana):** Inline drawer supporting Interest Payments, Part Principal Payments, and Full Settlement / Release — all logged to the Daybook.
- **Girvi Parchi (PNG & PDF):** A4 receipt featuring shop logo, borrower photo, pledged item specifications & photo gallery, loan & live interest summary, and 3-column proof footer (Fingerprint/Thumb Imprint, Borrower Signature, Owner Signature).
- **Hindi WhatsApp Reminders:** One-tap `याद दिलाएं` reminders in Hindi with principal, days elapsed, interest rate, interest due, and total payable amount (supports selecting any contact if phone number was left blank).

### 6. GST & Sales Reports (`Reports`)
- **Period Filters:** Daily, Monthly, Quarterly, and Yearly.
- **Accurate Calculations:** Net sales, taxable value, CGST, SGST, IGST, estimated profit, margin %, and pending udhari — **Credit Notes / Sales Returns subtract accurately** from all totals and HSN rows.
- **HSN-Wise GST Summary (GSTR-1 Ready):** Consolidated quantity, taxable value, CGST, SGST, IGST, and total per HSN code.
- **Daybook:** Recent payment receipts and payouts across billing and Girvi.
- **Exports:** Safe formula-neutralized **GSTR-1 CSV** export and **A4 PDF** report export.

### 7. Shop Settings, UPI QR, Signature & Backup (`Settings`)
- Full business profile: Shop Name, Tagline, Category, Owner Name, Phone, Alternate Phone, Email, Address, State, GSTIN, PAN, Udyam/MSME No., Bank Account Holder Name, Bank Name, Account Number, IFSC.
- **Shop Logo / Business Picture:** Upload directly from mobile or desktop; automatically embedded on bills and Girvi Parchis.
- **UPI QR Code:** Toggle between an **auto-generated dynamic UPI QR** (embeds the exact invoice amount) and your **custom uploaded UPI QR photo**.
- **Owner Signature:** Interactive touch/mouse signature drawing pad or image upload; automatically embedded on every invoice and Girvi receipt.
- **Defaults:** Invoice number prefix, default due days (automatically applied in Create Bill), default invoice theme, and default terms & conditions.
- **Data Portability:** Full **JSON Backup Export**, **JSON Restore**, and Reset to Demo Data.

### 8. PWA Installability & Offline Mode
- Configured with `vite-plugin-pwa`, Web App Manifest (`standalone` display mode), service worker auto-updates, compliant icons (`192x192`, `512x512`, `maskable 512x512`, and `180x180` iOS `apple-touch-icon.png`), and Google Fonts runtime caching.
- **In-App Install Button:** One-tap install prompt on Android/Chrome/Edge and guided **Share → Add to Home Screen** sheet on iOS Safari. Automatically hides when already running in installed standalone mode.
- **Offline Indicator Banner:** Shows a non-intrusive notice when offline while billing, stock, parties, and Girvi continue running from local storage.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI Framework | React 19 + TypeScript |
| Bundler & Dev Server | Vite 8 |
| Styling | Tailwind CSS v4 |
| Icons | `lucide-react` |
| Barcode / QR Scanning | `html5-qrcode` |
| Invoice & Parchi Rendering | HTML5 Canvas + `jspdf` + `qrcode` |
| Biometric Verification | WebAuthn API (`PublicKeyCredential`) |
| PWA / Offline Support | `vite-plugin-pwa` (Workbox) |
| Local Persistence | Browser `localStorage` (with JSON backup/restore) |

---

## Project Structure

```text
.
├── index.html                        # Entry HTML with PWA & iOS Safari meta tags
├── metadata.json                     # App metadata
├── package.json                      # Dependencies & npm scripts
├── tsconfig.json                     # TypeScript configuration
├── vite.config.ts                    # Vite + Tailwind + VitePWA configuration
├── public/                           # App icons & PWA assets
│   ├── icon.svg
│   ├── apple-touch-icon.png          # 180x180 PNG for iOS home screen
│   ├── pwa-192x192.png               # 192x192 standard icon
│   ├── pwa-512x512.png               # 512x512 standard icon
│   └── pwa-maskable-512x512.png      # 512x512 padded maskable icon for Android
├── src/
│   ├── main.tsx                      # App mount + PWA service worker registration
│   ├── index.css                     # Tailwind CSS v4 entry
│   ├── App.tsx                       # Root layout, navigation, state & interconnected handlers
│   ├── types/
│   │   └── billing.ts                # Core TypeScript types (Business, Party, Item, Invoice, Girvi)
│   ├── data/
│   │   └── seedBusinessData.ts       # Sample garment & Girvi seed dataset
│   ├── hooks/
│   │   └── usePWAInstall.ts          # Android/iOS install prompt & online status hooks
│   ├── components/
│   │   ├── OwnerHome.tsx             # Dashboard KPIs, quick actions & recent bills
│   │   ├── CreateBillView.tsx        # GST bill creator, quick-add product & barcode scan launcher
│   │   ├── BarcodeScannerModal.tsx   # Mobile rear-camera barcode/QR scanner + manual fallback
│   │   ├── InvoicesView.tsx          # Bill list, filters, mark-paid & safe delete
│   │   ├── InvoiceShareModal.tsx     # Live bill preview, theme switcher & PNG/PDF/WhatsApp share
│   │   ├── PartiesView.tsx           # Parties, aging buckets, Payment In/Out, Hindi reminders & delete
│   │   ├── ItemsStockView.tsx        # Inventory list, low-stock alerts, stock adjust & delete
│   │   ├── GirviView.tsx             # Girvi manager, optional capture, fingerprint, payments & Hindi reminders
│   │   ├── GirviReceiptModal.tsx     # Live Girvi Parchi preview & PNG/PDF/WhatsApp share
│   │   ├── GstReportsView.tsx        # Period reports, HSN GSTR-1 table, Daybook, CSV/PDF export
│   │   ├── BusinessSettingsView.tsx  # Profile, logo, UPI QR, owner signature & JSON backup/restore
│   │   ├── SignaturePad.tsx          # Reusable touch/mouse signature pad with optional camera upload
│   │   └── PWAInstallButton.tsx      # Install button, iOS guide modal & offline banner
│   └── utils/
│       ├── indianFormat.ts           # INR formatting, GST states, words converter, WhatsApp links
│       ├── imageHelpers.ts           # Mobile photo compression & Girvi interest calculator
│       ├── biometricHelper.ts        # WebAuthn mobile fingerprint verification helper
│       ├── invoiceExporter.ts        # Classic, Modern A4 & 80mm Thermal PNG/PDF generator
│       └── girviExporter.ts          # A4 Girvi Parchi PNG/PDF generator
├── frontend/                         # Optional Expo (React Native) mobile app starter
├── backend/                          # Optional Node.js + Express REST API starter
└── database/                         # Optional MongoDB / Mongoose schemas & indexes starter
```

---

## Local Development Setup

### Prerequisites
- **Node.js** (LTS v18+) and **npm**
- **VS Code** (recommended editor)

### Steps
```bash
# 1. Install dependencies
npm install

# 2. Start the development server
npm run dev

# 3. Type-check the codebase
npm run lint

# 4. Build for production (outputs dist/ with PWA service worker)
npm run build

# 5. Preview the production build locally
npm run preview
```

---

## Installing on Android & iOS (Free, No Security Warnings)

1. Open the deployed **HTTPS** URL of the app on your phone:
   - **Android (Chrome / Edge):** Tap the **Install** button in the top bar (or browser menu → **Install app**).
   - **iPhone / iPad (Safari):** Tap **Install** in the top bar to view steps, or tap **Share → Add to Home Screen → Add**.
2. The app installs full-screen onto your home screen, works offline via its cached service worker, and avoids Play Protect / sideloading certificate warnings.

---

## Optional Cloud Sync & Native Mobile Roadmap

If you later want multi-device cloud backup and standalone native builds using free tiers, the repository also includes starter folders (`frontend/`, `backend/`, `database/`):

1. **Cloud Database (Free):** Create a **MongoDB Atlas M0** shared cluster, create a database user, allow access (`0.0.0.0/0` for Render), and copy the `mongodb+srv://...` URI.
2. **Backend API (Free):** Deploy `backend/` on **Render** as a Node.js Web Service (`npm install && npm run build`, start `npm start`) with `MONGODB_URI`, JWT secrets, and `CORS_ORIGIN` environment variables.
3. **Offline-First Mobile Storage:** In `frontend/`, use `expo-sqlite` + `@react-native-community/netinfo` to read/write locally first and sync pending changes with your Render API whenever online.
4. **Native Builds:** Use **Expo EAS Build** (`eas build --platform android --profile preview` for APK, `--profile production` for Play Store AAB, and `--platform ios --profile preview` for iOS).

---

## Security & Platform Notes

- **No Hardcoded Secrets:** API keys, database URIs, and secrets belong in `.env` files (never committed to source control).
- **Safe Confirmation UX:** No browser `alert()`, `confirm()`, or `open()` popups are used — all deletions use inline two-tap confirmations.
- **Safe CSV Export:** Formula-prefix cells (`=`, `+`, `-`, `@`) are neutralized before export to prevent spreadsheet injection.
- **Compressed Mobile Images:** Photos uploaded from mobile cameras are resized and compressed in-browser before storing in `localStorage`.
- **Fingerprint Verification Privacy:** Mobile browsers enforce strict OS privacy rules and never expose raw fingerprint image pixels. Using the device's built-in fingerprint sensor creates a verified WebAuthn confirmation stamp, reference ID, and timestamp on the Girvi record and Parchi. (Requires HTTPS on a top-level browser tab; ink thumb photo and touch pad remain available as optional alternatives.)
- **Regular Backups:** Because the web app stores data locally inside the browser, use **Settings → Download Backup (JSON)** regularly to keep a safe copy.

---

## Author & Ownership

**SWAPNIL NEMA**  
Email: **nemaswapnil07@gmail.com**  
Date: **December 20, 2026**  

© 2026 **SWAPNIL NEMA**. All rights reserved.
