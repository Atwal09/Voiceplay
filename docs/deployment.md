# Hosted preview

This deployment is intended for a public demo, not production. It uses:

- **Vercel** for static web hosting.
- **Render Free** for the Express API and Socket.IO.
- **Neon Free** for PostgreSQL.

The free plans have limits. Render can sleep after 15 idle minutes, with a cold start of about one minute; its filesystem is temporary. Neon pauses idle compute and allows 1 GB per project. Vercel usage and custom-domain eligibility depend on its current plan terms.

## Set up the services

1. In Render, create a Blueprint from this repository's `main` branch. Render reads `render.yaml`; provide the Neon pooled PostgreSQL connection string for `DATABASE_URL`. Set `WEB_URL` to your frontend origin (for example, `https://craft-stack.studio`).
2. In Vercel, import the same GitHub repository and deploy the `main` branch. Vercel reads `vercel.json`; use the repository root as the project root.
3. In Vercel's production environment variables, set `VITE_API_URL` to the Render API URL (for example, `https://voiceplay-api.onrender.com`) and redeploy.
4. Add your custom domain in Vercel's project settings and configure the DNS records Vercel shows at your domain registrar. The configured domain should match Render's `WEB_URL`.
5. Confirm the API responds at `https://<render-api-host>/api/health` and the frontend loads at your custom domain.

Render generates `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. The API uses Render's `RENDER_EXTERNAL_URL` for public upload links unless `PUBLIC_URL` is explicitly set.

## Important limitations

- The API seeds demo records at startup. Seeded demo accounts have public test credentials; do not use this deployment for real users or sensitive data.
- Email and SMS sign-in codes are not delivered until a mail or SMS provider is configured.
- Uploaded avatar and cover files are stored on the API's local filesystem and are not durable on Render Free. The rest of the database is stored in Neon.
- The service limits and free-plan terms can change. Keep usage within each provider's free allowance; no paid resources are created by these config files.
