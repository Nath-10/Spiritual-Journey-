# Spiritual Journey Booking System

One organised journey, one destination, one travel event. Passengers book a seat and pay with **Telebirr** or **CBE Birr**; organisers manage bookings from a protected dashboard.

* **Frontend:** React 18, Vite, React Router, Axios, plain CSS (white, deep blue, gold)
* **Backend:** Node 18+, Express, MongoDB/Mongoose, JWT, bcryptjs, Helmet, express-rate-limit, CORS

```
backend/    Express API  (src/models, controllers, routes, middleware, services/payments, scripts)
frontend/   React site + admin dashboard
```

## 1. Run locally

Requirements: Node 18+, MongoDB running locally (or an Atlas URI).

```bash
# Backend
cd backend
cp .env.example .env
# set JWT_SECRET:  node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
npm install
npm run seed            # creates the sample journey
npm run create-admin    # prompts for name, email, and a hidden password
npm run dev             # http://localhost:5000

# Frontend (second terminal)
cd frontend
cp .env.example .env
npm install
npm run dev             # http://localhost:5173
```

With `PAYMENT_MODE=mock` (the default) the "Pay" button opens a **local payment simulator** served by the API where you can choose success, failure or cancel. No provider account is needed. The simulator returns 404 unless `PAYMENT_MODE=mock` and `NODE_ENV` is not `production`; the server refuses to start with mock mode in production.

Admin dashboard: http://localhost:5173/admin/login

## 2. How payment safety works

1. `POST /api/bookings` validates input, **atomically holds seats** (one MongoDB update checks capacity and increments, so concurrent requests cannot oversell), creates a unique booking reference (`SJ-XXXXXXXX`) and a unique transaction reference, then asks the provider for a payment URL.
2. The browser is sent to the provider. When it comes back to `/booking/:reference`, the page only **displays** server state. Anything the browser says about payment is ignored.
3. Booking status changes in exactly one function (`applyVerifiedResult` in `services/paymentService.js`), and only from a **server-to-server provider query** (`verify`). Callbacks are signature-checked, and even a valid callback only triggers that query.
4. Duplicate protection: the payment is claimed with an atomic conditional update (`status != successful`), so a repeated or concurrent callback cannot double-process. Seats are released with an atomic `seatsHeld: true` guard so they can only be released once.
5. The provider amount must equal the amount we requested, otherwise the booking is not confirmed and the payment is flagged for refund.
6. Unpaid bookings expire after `PENDING_HOLD_MINUTES`. Before expiring, the server asks the provider one last time. If money arrives after expiry, the server tries to take the seats back; if it cannot, the payment is flagged **requires refund** on the dashboard.

Statuses: payment `initiated | pending | successful | failed | cancelled`; booking `pending | confirmed | failed | cancelled | expired`.

This system does **not** issue refunds. Cancelling a paid booking releases the seats and flags the payment so an organiser can refund through the provider.

## 3. Telebirr and CBE Birr: what you must obtain

Real payment credentials and the authoritative API specification are issued only to approved merchants. Nothing here ships with working credentials, and nothing should be treated as certified until you test it in your provider's sandbox.

### Telebirr (`backend/src/services/payments/telebirr.js`)
Apply to Ethio telecom for a merchant account. You need from the onboarding pack: base URL and web-checkout URL (sandbox and production), Fabric App ID and Secret, Merchant App ID, Merchant short code, Telebirr's public key, and you generate/register your own RSA key pair.
The adapter implements the token, pre-order, signed checkout URL, order query and notification-signature flow. Lines tagged `[CONFIRM]` mark field names, values and the notification acknowledgement format that **must be checked against your merchant documentation**.

### CBE Birr (`backend/src/services/payments/cbebirr.js`)
CBE Birr's merchant specification is not public. The adapter is a complete HTTPS + HMAC-SHA256 layer in which every provider-specific detail sits in the **FIELD MAPPING** block and environment variables. Provide the initiate/verify URLs, merchant ID, API key and secret, and adjust the mapping functions if CBE's payload names or signing scheme differ (for example RSA signatures or form encoding).

Callback URLs to register with the providers (must be public HTTPS):

```
{API_PUBLIC_URL}/api/payments/telebirr/notify
{API_PUBLIC_URL}/api/payments/cbebirr/callback
```
During development you can expose your API with a tunnel (ngrok, cloudflared) and set `API_PUBLIC_URL` to it.

## 4. Sandbox, then production

| Stage | `PAYMENT_MODE` | Credentials/URLs |
|---|---|---|
| Local development | `mock` | none |
| Provider testing | `sandbox` | sandbox/UAT values from the provider |
| Live | `production` | live values; `NODE_ENV=production` |

Switching to production safely:
1. Complete provider UAT sign-off with real test transactions: success, failure, cancel, abandoned payment, duplicate callback, amount mismatch.
2. Keep secrets only in the server environment or a secret manager. Never commit `.env`, never put keys in `VITE_*` variables. Prefer `TELEBIRR_PRIVATE_KEY_FILE` pointing to a file readable only by the service user.
3. Set `NODE_ENV=production`, an `https://` `API_PUBLIC_URL`, `FRONTEND_URL` to your real site (CORS allows only this origin), and a fresh random `JWT_SECRET`.
4. Run behind HTTPS (reverse proxy). The app sets `trust proxy` in production so rate limiting sees real client IPs.
5. Use a MongoDB instance with authentication, network restrictions and backups.
6. Build the frontend (`npm run build`) and serve `frontend/dist` from a static host, with `VITE_API_URL` pointing at the API.
7. Create real admin accounts with `npm run create-admin`, and make a test booking with the smallest amount before announcing.

## 5. Security measures in this code

bcrypt password hashing (cost 12), account lockout after 5 failed logins, JWT (HS256, expiry) on every admin route, login rate limiting, rate limits on booking, status and callbacks, Helmet headers, CORS limited to the frontend origin, server-side validation of every input (Ethiopian phone format, passenger limits), regex-escaped search, body-size limits, generic error messages in production, constant-time HMAC comparison, RSA-PSS signature verification for Telebirr, and no secrets in frontend code.
Known trade-off: the admin JWT is kept in `sessionStorage` (cleared when the tab closes). For stricter protection, move it to an `httpOnly` cookie with CSRF protection.

## 6. API summary

Public: `GET /api/journey`, `POST /api/bookings`, `GET /api/bookings/:reference/status`
Callbacks: `POST /api/payments/telebirr/notify`, `POST /api/payments/cbebirr/callback`
Admin (Bearer token): `POST /api/admin/login`, `POST /api/admin/logout`, `GET /api/admin/me`, `GET /api/admin/stats`, `GET /api/admin/bookings?q=&paymentStatus=&status=&page=`, `GET|PATCH /api/admin/bookings/:id`, `POST /api/admin/bookings/:id/cancel`, `GET /api/admin/payments/:id`, `POST /api/admin/payments/:id/verify`

## 7. Customising the journey

Edit `backend/scripts/seed.js` (title, destination, dates, price, seats, itinerary) and run `npm run seed`. Re-seeding keeps the live seat count.

## 8. Printable ticket (matches the organiser's physical ticket)

After a payment is verified, the confirmation page (and the admin booking page) shows a numbered ticket per seat: tear-off stub on the left (name, phone, department, batch, number) and trip details on the right (departure place, departure and return time, travel date, price, number). Press **Print ticket**; the page prints on A4 landscape with only the tickets visible.

* Ticket numbers are sequential (001, 002, ...), assigned atomically and only after verified payment. Gaps can appear if two requests race; numbers are never reused.
* The Amharic wording, Ethiopian-calendar date and Ethiopian-clock times are stored as text in the journey's `ticket` block (see `backend/scripts/seed.js`), so nothing is auto-converted. Edit and re-run `npm run seed`.
* Optional artwork: put `logo.png` and `ticket-bg.jpg` (church photo) in `frontend/public/`. Without them the ticket uses a plain gold/navy design.
* Passengers booking several seats get one ticket per seat, all showing the booker's name.

## 9. Status of this code

The code was written to be complete and was syntax-checked, and the Telebirr signing routine and phone validation were exercised in isolation. It has **not** been run against a live MongoDB or real provider sandboxes in the environment where it was generated. Run the local flow in mock mode first, then test against provider sandboxes before taking real money.
