# Indore Waterproofing — Website & Secure Admin Dashboard

A complete, production-oriented waterproofing business website built on **Cloudflare Workers**, **Cloudflare D1 (SQLite)**, **Cloudflare Turnstile** (anti-spam), and **Cloudflare Access** (Zero Trust admin authentication).

---

## 1. Project Structure

```text
waterproofing-website/
├── public/                                  # Static website files served by Cloudflare Assets
│   ├── index.html                           # Home page (/)
│   ├── about/index.html                     # About Us (/about/)
│   ├── services/
│   │   ├── index.html                       # Services overview (/services/)
│   │   ├── terrace-waterproofing/index.html
│   │   ├── bathroom-waterproofing/index.html
│   │   ├── roof-waterproofing/index.html
│   │   ├── basement-waterproofing/index.html
│   │   ├── water-tank-waterproofing/index.html
│   │   └── commercial-waterproofing/index.html
│   ├── projects/index.html                  # Projects / Gallery (/projects/)
│   ├── blog/index.html                      # Blog & Guides (/blog/)
│   ├── contact/index.html                   # Contact & Enquiry Form (/contact/)
│   ├── privacy-policy/index.html            # Privacy Policy (/privacy-policy/)
│   ├── terms-and-conditions/index.html      # Terms & Conditions (/terms-and-conditions/)
│   ├── admin/index.html                     # Admin Dashboard (/admin/, noindex)
│   ├── images/                              # Distinct illustrative images (hero + 6 services)
│   ├── style.css                            # Dark green, white, gold, light neutral design system
│   ├── script.js                            # Mobile nav, WhatsApp/Call links, enquiry submission
│   ├── admin.js                             # Admin dashboard table, search, filter, status/quote update, CSV export
│   ├── robots.txt                           # SEO crawl rules (blocks /admin/ and /api/)
│   └── sitemap.xml                          # SEO sitemap
├── src/
│   └── worker.js                            # Backend API + Turnstile + Cloudflare Access JWT verification
├── migrations/
│   └── 0001_create_enquiries.sql            # D1 database schema and indexes
├── wrangler.jsonc                           # Cloudflare Workers + D1 + Assets configuration
├── package.json                             # npm scripts
├── .dev.vars.example                        # Template for local secrets
└── .gitignore
```

---

## 2. How to Run Locally (Beginner Step-by-Step)

You need **Node.js** (already installed on your PC). Open PowerShell inside `waterproofing-website/`:

```powershell
cd "path\to\waterproofing-website"

# 1. Install Wrangler (Cloudflare's dev & deploy tool)
npm install

# 2. Create your local secrets file from the example
Copy-Item .dev.vars.example .dev.vars
```

If you want to test the `/admin/` dashboard locally on `localhost`, open `.dev.vars` and uncomment:
```ini
ALLOW_LOCAL_DEV_ADMIN=true
```
(This only works on `localhost`/`127.0.0.1` and is ignored on any public domain.)

```powershell
# 3. Create the local D1 database tables
npm run db:local

# 4. Start the local website + API server
npm run dev
```

Open the URL printed in PowerShell (usually `http://localhost:8787`):
- Website: `http://localhost:8787/`
- Admin Dashboard: `http://localhost:8787/admin/`

---

## 3. Before Deploying to Production (Checklist)

1. **Business Details:**
   - Replace `"Indore Waterproofing"` with your final business name across HTML files.
   - Set `BUSINESS_PHONE`, `GOOGLE_REVIEWS_URL`, and `SOCIAL_URLS` in `public/script.js`.
   - Replace the clearly labeled placeholder stats/reviews on `public/index.html` with verified numbers and genuine customer reviews.
   - Replace the illustrative images in `public/images/` with real completed-project photos when ready.
   - Update the domain in `public/robots.txt` and `public/sitemap.xml`.

2. **Cloudflare Turnstile (Anti-Spam):**
   - Create a Turnstile widget in Cloudflare Dashboard -> Turnstile.
   - Replace `1x00000000000000000000AA` in `public/index.html` and `public/contact/index.html` with your real **Site Key**.
   - Store your real **Secret Key** in Cloudflare (never in code):
     ```powershell
     npx wrangler secret put TURNSTILE_SECRET
     ```

3. **Cloudflare D1 Database:**
   ```powershell
   npx wrangler login
   npx wrangler d1 create waterproofing-db
   ```
   Copy the returned `database_id` into `wrangler.jsonc` (replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`), then run:
   ```powershell
   npm run db:remote
   ```

4. **Cloudflare Access (Secure Admin Dashboard):**
   - In Cloudflare Zero Trust -> Access -> Applications, add a Self-Hosted application protecting `yourdomain.com/admin*` and `yourdomain.com/api/admin/*`.
   - Restrict access to your admin email(s) with One-Time PIN or Google/Microsoft login.
   - Set the two secrets so `src/worker.js` cryptographically verifies every admin JWT:
     ```powershell
     npx wrangler secret put CF_ACCESS_TEAM_DOMAIN
     npx wrangler secret put CF_ACCESS_AUD
     ```
     (`CF_ACCESS_TEAM_DOMAIN` is like `yourteam.cloudflareaccess.com`, without `https://`.)

5. **Deploy:**
   ```powershell
   npm run deploy
   ```
