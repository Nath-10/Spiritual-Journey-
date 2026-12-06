# Deploying Spiritual Journey Booking System (Render + MongoDB Atlas)

The project is set up as a **single full-stack Node service** — the backend automatically serves the built React website (`frontend/dist`) and the `/api` routes from one URL.

---

## Step 1: Create a Free MongoDB Atlas Database
1. Go to https://www.mongodb.com/atlas and create a free **M0** cluster.
2. Create a database user (username + password).
3. Under **Network Access**, add `0.0.0.0/0` so Render can connect.
4. Click **Connect -> Drivers** and copy your connection string (`mongodb+srv://...`).

---

## Step 2: Push `Spiritual_Journey` to GitHub
Push the `Spiritual_Journey` folder to a GitHub repository. (`.gitignore` already excludes `.env` and `node_modules`.)

---

## Step 3: Deploy on Render (1 Web Service)
1. Go to https://render.com -> **New -> Web Service** (or **Blueprint** using `render.yaml`).
2. Connect your GitHub repo.
3. Settings (auto-filled if using `render.yaml`):
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
4. Add these **Environment Variables** in Render:
   - `NODE_ENV` = `production`
   - `MONGODB_URI` = *(your MongoDB Atlas `mongodb+srv://...` string)*
   - `JWT_SECRET` = *(any 64+ random characters)*
   - `PAYMENT_MODE` = `chapa` *(or `manual` if using Bank Transfer only)*
   - `CHAPA_SECRET_KEY` = *(your `CHASECK_TEST-...` or live `CHASECK-...` key from https://dashboard.chapa.co)*
   - `CHAPA_WEBHOOK_SECRET` = *(any secret string — paste the exact same secret in Chapa Dashboard -> Settings -> Webhooks)*
   - `AUTO_SEED` = `true`
   - `ADMIN_EMAIL` = *(leader's admin login email)*
   - `ADMIN_PASSWORD` = *(strong password, 12+ characters)*
   - `MANUAL_BANK_NAME` = `Commercial Bank of Ethiopia`
   - `MANUAL_BANK_ACCOUNT` = *(your fellowship CBE account)*
   - `MANUAL_BANK_HOLDER` = `ቅድስተ ማርያም ግቢ ጉባኤ`
   - `MANUAL_TELEBIRR` = *(your fellowship Telebirr number)*

*(Render automatically sets `RENDER_EXTERNAL_URL`, so `API_PUBLIC_URL` and `FRONTEND_URL` are auto-detected unless you attach a custom domain.)*

---

## Step 4: Configure Chapa Webhook (Once Deployed)
In **https://dashboard.chapa.co -> Settings -> Webhooks**:
- **Webhook URL:** `https://YOUR-APP.onrender.com/api/payments/chapa/webhook`
- **Webhook Secret:** the same value as `CHAPA_WEBHOOK_SECRET` in Render.

---

## First Login
1. Visit `https://YOUR-APP.onrender.com/admin/login` and sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
2. Open **Journey settings** (`/admin/journey`) to update the trip title, date, price, seat count, and Amharic ticket wording.
