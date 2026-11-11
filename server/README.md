# Anirudh Kumar CMS API

Node.js and Express API with MySQL. The public React site keeps its current design and reads published content from this API when it is reachable. Drafts are never returned by the public endpoints.

## Local setup

1. Install MySQL and note the host, port, user, and password. This machine already has MySQL on ports 3306 and 3307. Workbench is configured for port 3307.
2. Copy `.env.example` to `.env`.
3. Set `DB_PORT`, `DB_USER`, and `DB_PASSWORD`.
4. Set `JWT_SECRET` to a long random string.
5. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (a simple login id is fine, password at least 6 characters).
6. From this folder run:

```bash
npm install
npm run seed
npm run create-admin
npm run dev
```

7. In the website folder, run `npm run dev` and open `http://localhost:3000/admin`.

The Vite dev server proxies `/api` and `/uploads` to `http://127.0.0.1:4000`.

## What the admin can change

Dashboard counts, homepage, about, services, skills, case studies, process steps, pricing, testimonials, blog posts, FAQ, contact details, navigation, footer, media, appearance, animation and sound settings, SEO fields, and enquiries. Create, edit, delete, reorder, and publish or unpublish are real database writes.

## Authentication

Login uses bcrypt and an HttpOnly cookie. Write requests also require the CSRF token issued at login. There is no public registration. Login is rate limited. Change the password inside Admin Settings.

Forgot password sends email only when `SMTP_HOST` is set. If email is not configured, the API says so and does not pretend a message was sent. Use `npm run create-admin` to set a new password from `ADMIN_PASSWORD`.

## Images

Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` for persistent cloud storage. Without those, uploads are stored in `server/uploads`, which is only suitable for a long-running Node server, not a temporary serverless disk.

## Contact form

`POST /api/public/contact` validates the message and saves it. Success is returned only after the insert. Optional enquiry email uses `NOTIFY_EMAIL` when SMTP is configured.

## Public API

- `GET /api/public/content` published content only
- `GET /api/public/blog/:slug`
- `POST /api/public/contact`
- `GET /api/public/sitemap.xml`
- `GET /api/public/robots.txt`
- `GET /api/health`

Admin routes live under `/api/admin` and require the login cookie. Collection routes:

- `GET|POST /api/admin/resources/:name`
- `PUT|DELETE /api/admin/resources/:name/:id`
- `POST /api/admin/resources/:name/reorder`
- Names: `services`, `skills`, `steps`, `testimonials`, `faqs`, `navigation`
- Pricing: `/api/admin/pricing`
- Case studies: `/api/admin/case-studies`
- Posts: `/api/admin/posts`, `POST /api/admin/posts/:id/duplicate`
- Settings: `/api/admin/settings/:name` for `hero`, `about`, `footer`, `contact`, `appearance`, `interaction`
- SEO: `GET|PUT /api/admin/seo`
- Enquiries: `/api/admin/enquiries` and `/api/admin/enquiries.csv`
- Media: `/api/admin/media`

## Production

Run this API on a Node host with a persistent MySQL database. Set `COOKIE_SECURE=true`, `CORS_ORIGIN` to the public site origin, and `PUBLIC_SITE_URL` to `https://anirudh-kumar.vercel.app`.

Build the website with:

```bash
VITE_API_URL=https://your-api-host npm run build
```

Do not commit `.env`. Take MySQL backups with `mysqldump`. Restore with the `mysql` client. The schema is in `src/schema.sql`.
