# ✈️ SkyWatch Alerts

**SkyWatch Alerts** is a real-time flight tracking and proximity alert system that keeps you informed about aircraft activity in your area. Built with Next.js, Leaflet, Firebase, and ADS-B.lol live telemetry, it is ideal for aviation enthusiasts, drone pilots, researchers, and anyone curious about local air traffic.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-skywatch--alerts.vercel.app-0ea5e9?style=for-the-badge&logo=vercel)](https://skywatch-alerts.vercel.app)
[![Winter of Code](https://img.shields.io/badge/Winter%20of%20Code-2027-38bdf8?style=for-the-badge)](https://www.winterofcode.xyz/#timeline)
[![GitHub Stars](https://img.shields.io/github/stars/Dnyaneshpise/skywatch_alerts?style=for-the-badge&color=facc15)](https://github.com/Dnyaneshpise/skywatch_alerts/stargazers)
[![GitHub Issues](https://img.shields.io/github/issues/Dnyaneshpise/skywatch_alerts?style=for-the-badge&color=22c55e)](https://github.com/Dnyaneshpise/skywatch_alerts/issues)

---

## ❄️ Winter of Code 2027

🚀 **SkyWatch Alerts is an official participating project in [Winter of Code 2027](https://www.winterofcode.xyz/#timeline)!**

We are thrilled to welcome contributors of all skill levels to collaborate, ship real features, and grow with the SkyWatch Alerts community.

### 📅 Program Timeline
Check the full schedule at **[winterofcode.xyz/#timeline](https://www.winterofcode.xyz/#timeline)**:
- **Registration & Onboarding:** Open until **January 15, 2027**
- **60-Day Contribution Sprint:** **January 16 – March 15, 2027**

### 🎯 How to Participate
1. **Pick an issue** tagged with `level 1` (Beginner) or `level 2` (Medium) in the [Issues tab](https://github.com/Dnyaneshpise/skywatch_alerts/issues).
2. **Comment on the issue** to get assigned before opening a pull request.
3. **Read** [Contributing.md](Contributing.md) and [LEARN.md](LEARN.md) to set up your local environment.
4. **Ship clean PRs** with passing `npm run lint` and `npm run build` checks.

---

## 🚀 Features

### 📡 Live Flight Tracking
Track aircraft in real-time on an interactive Leaflet radar map, displaying:
- Altitude, speed, and heading
- Callsign, ICAO24 hex, and aircraft details
- Live search, filtering, and auto-centering on your location

### 🔔 Smart Proximity & Telegram / Email Alerts
Get notified when an aircraft enters your configured radius:
- Use browser geolocation or pick coordinates directly on the map
- Customize alert radius and filters
- Receive alerts via **Telegram Bot**, **Resend Email**, or a **custom webhook**
- Sign in with Email/Password, Google Auth, or **Telegram OTP**

### 📊 Flight Statistics & Fun Section
- Real-time flight statistics dashboard (`/statistics`)
- Interactive aviation facts and mini quiz (`/fun-section`)
- User profile, feedback, and contact pages

---

## 📁 Project Structure

```text
skywatch_alerts/
├─ .github/                         # Issue/PR templates & automation workflows
├─ public/                          # Static assets & README screenshots
├─ scripts/
│  ├─ check-alerts.mjs              # CLI alert-check runner
│  └─ backfill-telegram-accounts.mjs
├─ src/
│  ├─ app/                          # Next.js App Router pages & API routes
│  │  ├─ about/                     # About page
│  │  ├─ alerts/                    # Proximity alerts management
│  │  ├─ contact/                   # Contact page
│  │  ├─ Dashboard/                 # Live radar dashboard
│  │  ├─ feedback/                  # Feedback page
│  │  ├─ fun-section/               # Interactive aviation quiz & facts
│  │  ├─ profile/                   # User profile & Telegram linking
│  │  ├─ signin/ & signup/          # Auth pages (Email, Google, Telegram OTP)
│  │  ├─ statistics/                # Flight analytics dashboard
│  │  └─ api/                       # Route handlers
│  │     ├─ alerts/                 # Alert CRUD & cron check endpoint
│  │     ├─ auth/                   # Session & Telegram OTP endpoints
│  │     ├─ contributors/           # Dynamic SVG (10 random contributors)
│  │     ├─ feedback/               # Feedback persistence
│  │     ├─ flights/                # Proxy to ADS-B.lol live flight API
│  │     └─ telegram/               # Bot linking, status, and webhook
│  ├─ components/                   # UI, map (LiveRadar), navbar, footer
│  ├─ hooks/                        # UseAuth & useLocation hooks
│  ├─ lib/                          # ADS-B client, Firebase, server helpers
│  └─ types/                        # TypeScript types
├─ .env.local.example               # Environment variable template
├─ Contributing.md                  # Contribution & PR workflow guide
├─ LEARN.md                         # Detailed installation & learning guide
└─ package.json                     # Dependencies & scripts
```

---

## 📦 Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Leaflet.js, Framer Motion
- **Backend:** Next.js Route Handlers (`src/app/api/*`)
- **Auth & Database:** Firebase Authentication (Email/Password, Google, Custom Token / Telegram OTP) & Cloud Firestore
- **Flight Telemetry:** [ADS-B.lol](https://api.adsb.lol/) live aircraft API
- **Notifications:** Telegram Bot API, Resend Email API, or custom alert webhook

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** `18+` (LTS recommended) and **npm**
- **Git**
- A **Firebase** project (Authentication + Cloud Firestore enabled)

### Installation
1. **Fork & Clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/skywatch_alerts.git
   cd skywatch_alerts
   ```
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Configure environment variables:**
   Copy `.env.local.example` to `.env.local` and fill in your Firebase keys (and optional notification keys):
   ```bash
   cp .env.local.example .env.local
   ```
4. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

For a complete walkthrough, see **[LEARN.md](LEARN.md)** and **[Contributing.md](Contributing.md)**.

### 🐳 Run with Docker
1. Ensure `.env.local` is configured (see `.env.local.example`).
2. Build and start the container:
   ```bash
   docker compose --env-file .env.local up --build
   ```
   Or build directly with `docker build` (passing `NEXT_PUBLIC_FIREBASE_*` as `--build-arg`) and run:
   ```bash
   docker run -p 3000:3000 --env-file .env.local skywatch-alerts
   ```

### ☁️ Free Deployment Options
- **Vercel (Recommended for Next.js):** Zero-config deployments from GitHub with automatic preview URLs.
- **Cloudflare Workers / Pages (OpenNext):** Free global edge hosting.
- **Docker-based Free Tiers:** **Render** (free Web Service), **Fly.io** (free allowance), **Koyeb**, or **Oracle Cloud Always Free** VM using the included `Dockerfile`.

---

## 📸 Screenshots

### 🏠 Home Page
![Home Page](./public/screenshots/home.png)

### ℹ️ About Page
![About Page](./public/screenshots/about.png)

### 🚨 Alert Page
![Alert Page](./public/screenshots/alert.png)

---

## ⭐ Support & Start Contributing!

If you like **SkyWatch Alerts** or are participating in **Winter of Code 2027**, please **give this repository a ⭐ Star** on GitHub! Starring the project helps more open-source contributors discover it and keeps the community growing.

[![Star this repo](https://img.shields.io/badge/⭐%20Star%20This%20Repo-Dnyaneshpise%2Fskywatch__alerts-facc15?style=for-the-badge&logo=github)](https://github.com/Dnyaneshpise/skywatch_alerts)
[![Explore Issues](https://img.shields.io/badge/🐛%20Browse%20Open%20Issues-Winter%20of%20Code-0ea5e9?style=for-the-badge&logo=github)](https://github.com/Dnyaneshpise/skywatch_alerts/issues)

---

## 🤝 Featured Contributors

Every page refresh randomly selects **10 contributors** from the SkyWatch Alerts community! Refresh the page to discover more contributors:

<p align="center">
  <a href="https://github.com/Dnyaneshpise/skywatch_alerts/graphs/contributors">
    <img src="https://skywatch-alerts.vercel.app/api/contributors" alt="Featured SkyWatch Alerts Contributors (10 randomly picked on every refresh)" />
  </a>
</p>

<p align="center">
  <sub>Want to see your avatar here? Pick a <code>level 1</code> or <code>level 2</code> issue and open your first PR! • <a href="https://github.com/Dnyaneshpise/skywatch_alerts/graphs/contributors">View all contributors →</a></sub>
</p>

---

## ❓ Troubleshooting

- **Firebase auth or Firestore errors:** Verify all `NEXT_PUBLIC_FIREBASE_*` values and `FIREBASE_SERVICE_ACCOUNT` in `.env.local`.
- **Notifications not sending:** Configure either `RESEND_API_KEY` + `ALERT_FROM_EMAIL`, `TELEGRAM_BOT_TOKEN` + `TELEGRAM_BOT_USERNAME`, or `ALERT_WEBHOOK_URL` in `.env.local`.
- **Live flights not loading:** Check your internet connection and verify `/api/flights` can reach `https://api.adsb.lol/`.
- **Map tiles or geolocation issues:** Allow location permissions in your browser or enter coordinates manually.

---

## ⚠️ Disclaimer

SkyWatch Alerts is for **informational purposes only**. It should not be used for critical aviation decisions or safety-sensitive operations. Always rely on official aviation authorities for flight safety information.

## 📄 License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
