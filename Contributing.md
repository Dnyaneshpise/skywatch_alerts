# Contributing to SkyWatch Alerts

Thank you for your interest in contributing to **SkyWatch Alerts**!  
If you are joining us through **[Winter of Code 2027](https://www.winterofcode.xyz/#timeline)** or as an independent open-source contributor, please follow this guide to get started smoothly.

---

## ❄️ Winter of Code 2027 Guidelines

- **Program Timeline:** [winterofcode.xyz/#timeline](https://www.winterofcode.xyz/#timeline)
  - **Registration & Onboarding:** Open until **January 15, 2027**
  - **60-Day Contribution Sprint:** **January 16 – March 15, 2027**
- **Issue Labels:**
  - `level 1` / `good first issue` — Beginner-friendly tasks (UI polish, accessibility, docs, tests)
  - `level 2` — Medium-complexity features, API routes, map & alert enhancements
- **Assignment Rule:** Always comment on an issue and wait to be assigned before opening a pull request. Duplicate or unassigned PRs may be closed.

---

## 🛠️ Setting Up Your Development Environment

1. **Star & Fork the Repository**  
   Give the repo a ⭐ **Star** on GitHub and click **Fork** to create your own copy.

2. **Clone Your Fork**
   ```bash
   git clone https://github.com/<your-username>/skywatch_alerts.git
   cd skywatch_alerts
   ```

3. **Add Upstream Remote**
   ```bash
   git remote add upstream https://github.com/Dnyaneshpise/skywatch_alerts.git
   ```

4. **Install Dependencies**
   ```bash
   npm install
   ```

5. **Set Up Firebase**
   - Create a project in the [Firebase Console](https://console.firebase.google.com/).
   - Add a Web App and enable **Cloud Firestore** + **Authentication** (**Email/Password** and **Google**).
   - Generate a Service Account key if you are testing server-side Firestore writes or Telegram OTP login.

6. **Create `.env.local`**
   Copy `.env.local.example` to `.env.local` and fill in your values:
   ```bash
   cp .env.local.example .env.local
   ```
   Minimum required for client-side development:
   ```ini
   NEXT_PUBLIC_FIREBASE_API_KEY="your-api-key"
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-auth-domain"
   NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-storage-bucket"
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="your-sender-id"
   NEXT_PUBLIC_FIREBASE_APP_ID="your-app-id"
   ```

7. **Run the Development Server**
   ```bash
   npm run dev
   ```
   Visit [http://localhost:3000](http://localhost:3000).

   *Optional — Run via Docker:*
   ```bash
   docker compose --env-file .env.local up --build
   ```

---

## 🔀 Pull Request Workflow

1. **Sync with `main`:**
   ```bash
   git checkout main
   git pull upstream main
   ```
2. **Create a Descriptive Branch:**
   ```bash
   git checkout -b feat/short-description
   # or: fix/short-description
   ```
3. **Make Focused Changes:**
   - Keep commits clean and scoped to your assigned issue.
   - Do not commit `.env.local`, credentials, or editor/agent directories.
4. **Run Checks Locally Before Pushing:**
   ```bash
   npm run lint
   npm run build
   ```
5. **Open a Pull Request:**
   - Reference the issue in your PR description (`Closes #<issue-number>`).
   - Include screenshots or screen recordings for UI changes.

---

## 📜 Code of Conduct

Please read and follow [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) in all discussions, issues, and reviews.
