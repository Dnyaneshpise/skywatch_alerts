# ✈️ SkyWatch Alerts – Installation & Developer Guide

Welcome to **SkyWatch Alerts**! Whether you are exploring the codebase for **[Winter of Code 2027](https://www.winterofcode.xyz/#timeline)** or setting up the project locally for the first time, this guide walks you through the architecture and setup.

---

## 🌟 What is SkyWatch Alerts?

SkyWatch Alerts provides real-time airspace awareness by combining live ADS-B flight telemetry with customizable proximity alerts (via Telegram Bot, Email, or Webhooks), flight statistics, and an interactive aviation section.

---

## 📁 Project Structure

```text
skywatch_alerts/
├─ .github/                      # Workflows & issue templates
├─ public/                       # Static assets & screenshots
├─ scripts/
│  ├─ check-alerts.mjs           # CLI script to trigger alert checks
│  └─ backfill-telegram-accounts.mjs
├─ src/
│  ├─ app/                       # Next.js App Router pages & API routes
│  │  ├─ Dashboard/              # Live radar dashboard
│  │  ├─ alerts/                 # Proximity alert configuration
│  │  ├─ statistics/             # Real-time flight statistics
│  │  ├─ fun-section/            # Aviation facts & mini quiz
│  │  ├─ profile/                # User profile & Telegram linking
│  │  ├─ signin/ & signup/       # Email, Google, and Telegram OTP auth
│  │  └─ api/                    # Server-side route handlers
│  │     ├─ alerts/              # Alert CRUD & cron check
│  │     ├─ auth/                # Session & Telegram OTP routes
│  │     ├─ contributors/        # Dynamic SVG endpoint for README
│  │     ├─ feedback/            # Feedback endpoint
│  │     ├─ flights/             # ADS-B.lol proxy
│  │     └─ telegram/            # Telegram bot link/status/webhook
│  ├─ components/                # UI, Leaflet map, navbar, footer
│  ├─ hooks/                     # UseAuth & useLocation
│  ├─ lib/                       # ADS-B client, Firebase, server helpers
│  └─ types/                     # TypeScript definitions
├─ .env.local.example            # Environment variable template
├─ Contributing.md               # Contribution & PR guidelines
├─ LEARN.md                      # You are here
├─ README.md                     # Project overview
└─ package.json                  # Dependencies & scripts
```

---

## 🛠️ Installation & Setup

### Prerequisites
- [Node.js](https://nodejs.org/) **v18 or higher** (LTS recommended)
- **npm** (comes with Node.js)
- **Git**

### 1. Fork & Clone the Repository
```bash
git clone https://github.com/<your-username>/skywatch_alerts.git
cd skywatch_alerts
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy the example environment file:
```bash
cp .env.local.example .env.local
```
Fill in your Firebase Web App keys (`NEXT_PUBLIC_FIREBASE_*`) and optional server-side keys (`FIREBASE_SERVICE_ACCOUNT`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`, `CRON_SECRET`).

### 4. Run Locally
```bash
# Development server (hot reload)
npm run dev

# Production build & start
npm run build
npm run start

# Lint check
npm run lint
```

### 5. Run with Docker (Optional)
The repository includes a multi-stage `Dockerfile` (using Next.js `standalone` output) and `docker-compose.yml`:
```bash
docker compose --env-file .env.local up --build
```
Note: `NEXT_PUBLIC_FIREBASE_*` variables are baked in at build time, while server secrets (`FIREBASE_SERVICE_ACCOUNT`, `TELEGRAM_BOT_TOKEN`, `RESEND_API_KEY`, `CRON_SECRET`) are loaded at runtime via `.env.local`.

Open [http://localhost:3000](http://localhost:3000) to view the app.

---

## 🤝 Next Steps
Ready to contribute? Check out [Contributing.md](Contributing.md) and browse the `level 1` and `level 2` issues on GitHub!
