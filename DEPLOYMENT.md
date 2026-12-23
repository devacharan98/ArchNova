# ArchNova — Production Deployment & Operations Guide

## 1. Architecture Summary

ArchNova is a client-centric Next.js 16 (App Router) architectural drafting and 3D visualization platform:
- **Routes**: `/` (editorial landing), `/workspace` (2D CAD editor, OpenCV.js / Tesseract.js recognition, Three.js / React Three Fiber 3D studio), `/api/health` (lightweight JSON readiness endpoint), `/robots.txt`, and `/sitemap.xml`.
- **Database / Secrets**: None required. Floor-plan recognition, 3D geometry generation, and `.OBJ`/`.SVG`/`.PNG`/JSON exports execute in the browser. Project state persists locally via browser `localStorage` and `.archnova.json` exports.
- **Fonts & Large Assets**: Google Fonts (`Space Grotesk`, `Inter`, `JetBrains Mono`) are bundled at `next build` time. The lazy OpenCV Web Worker runtime (`public/opencv/opencv.js`, ~13.3 MB) loads only when the user opens the Recognition workflow.

---

## 2. Environment Configuration

Copy `.env.example` to `.env.local` (for local preview) or configure in your hosting dashboard:

```bash
NEXT_PUBLIC_SITE_URL=https://archnova.example.com
NEXT_PUBLIC_APP_ENV=production
NEXT_PUBLIC_ENABLE_DIAGNOSTICS=true
```

No server API keys or private secrets are needed. Keep `.env*` files (except `.env.example`) out of version control.

---

## 3. Recommended Zero-Rupee Hosting Options

### Option A (Recommended): Vercel Hobby (Free Tier)
1. Initialize Git inside the repository and push to a private/public GitHub repository.
2. Import the project in Vercel, setting **Root Directory** to `archnova`.
3. Confirm build settings:
   - **Install Command**: `npm install`
   - **Build Command**: `npm run build`
   - **Environment Variables**: `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_ENV=production`, `NEXT_PUBLIC_ENABLE_DIAGNOSTICS=true`.
4. **Domain & HTTPS**: Add your custom domain in Vercel **Settings → Domains**, configure the prompted `A` (`76.76.21.21`) or `CNAME` DNS record at your registrar, and let Vercel provision TLS 1.3 SSL and automatic HTTP → HTTPS redirects. Enable edge HSTS (`Strict-Transport-Security`) once HTTPS is verified.

### Option B: Self-Hosted (`next start` behind Caddy Reverse Proxy)
On an Ubuntu/Debian VM with Node.js 20+:

```bash
cd archnova
npm ci
npm test
npx tsc --noEmit
npm run build
NODE_ENV=production npm run start
```

Example **Caddyfile** (automatic Let's Encrypt HTTPS, Brotli/Gzip compression, and HSTS):

```caddyfile
archnova.example.com {
  encode zstd gzip
  header Strict-Transport-Security "max-age=31536000; includeSubDomains"
  reverse_proxy 127.0.0.1:3000
}
```

---

## 4. Security Headers & CSP Notes

`next.config.ts` configures:
- `X-Frame-Options: DENY` & `frame-ancestors 'none'` (clickjacking protection)
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `Content-Security-Policy` scoped to permit Next hydration, WebGL canvases, `blob:` / `data:` image underlays and exports, `/workers/floorplan-cv.worker.js`, `'wasm-unsafe-eval'` / `'unsafe-eval'` for Emscripten `opencv.js` & Tesseract WASM, and `https://cdn.jsdelivr.net` + `https://tessdata.projectnaptha.com` for optional OCR traineddata.
- `Cache-Control` immutable headers for `/opencv/*` and `/tesseract/*`, long-lived SWR headers for `/images/*` and `/test-plans/*`, and `no-store` on `/api/health`.

---

## 5. Monitoring, Backup & Disaster Recovery

- **Uptime Healthcheck**: Point any free monitor (e.g., UptimeRobot) at `GET /api/health` expecting HTTP `200` and `"status": "ok"`.
- **Client Diagnostics**: Unexpected runtime exceptions inside `/workspace` are captured by `StudioErrorBoundary` into a bounded (`25` entries) `sessionStorage` log with `data:image/...` strings automatically scrubbed. Users receive a 1-click **`DOWNLOAD RECOVERY .JSON`** button backed by `localStorage`.
- **Application Rollback**:
  - Tag known-good commits before deploying (`git tag -a v1.0.0 -m "ArchNova release"`).
  - On Vercel: open **Deployments** and promote the previous immutable deployment (`Instant Rollback`).
  - Self-hosted: check out the previous Git tag, run `npm run build`, and restart the process manager (`pm2` / `systemd`).
- **User Project Backup**: Recommend users periodically save `.archnova.json` backups via **`SAVE JSON`**; oversized blueprint underlays automatically drop on `localStorage` quota fallback so vector CAD geometry stays preserved.
