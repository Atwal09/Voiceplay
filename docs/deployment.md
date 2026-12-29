# Free hosted preview

This deployment is intended for a public demo, not production. It uses:

- **AWS Amplify Basic** for static web hosting.
- **Render Free** for the Express API and Socket.IO.
- **Neon Free** for PostgreSQL.

The free plans have limits. Render can sleep after 15 idle minutes, with a cold start of about one minute; its filesystem is temporary. Neon pauses idle compute and allows 1 GB per project. Amplify Basic pauses service when its included limits are reached. Use the provider-assigned subdomains until you have a domain you own.

## Set up the services

1. Create a Neon Free project and copy its pooled PostgreSQL connection string.
2. In Render, create a Blueprint from this repository's `main` branch. Render reads `render.yaml`; provide the Neon connection string for `DATABASE_URL`. `WEB_URL` can be updated after Amplify gives you the frontend URL.
3. In AWS Amplify, create a web app from the same GitHub repository and deploy the `main` branch. Amplify reads `amplify.jsonc`.
4. In Amplify's environment variables, set `VITE_API_URL` to the Render API URL (for example, `https://voiceplay-api.onrender.com`) and redeploy.
5. Set Render's `WEB_URL` to the Amplify app URL and redeploy the API. This is required for Socket.IO browser connections.
6. Confirm the API responds at `https://<render-api-host>/api/health`.

Render generates `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`. The API uses Render's `RENDER_EXTERNAL_URL` for public upload links unless `PUBLIC_URL` is explicitly set.

## Important limitations

- The API seeds demo records at startup. Seeded demo accounts have public test credentials; do not use this deployment for real users or sensitive data.
- Email and SMS sign-in codes are not delivered until a mail or SMS provider is configured.
- Uploaded avatar and cover files are stored on the API's local filesystem and are not durable on Render Free. The rest of the database is stored in Neon.
- The service limits and free-plan terms can change. Keep usage within each provider's free allowance; no paid resources are created by these config files.
