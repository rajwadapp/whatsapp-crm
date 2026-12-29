# WhatsApp webhook worker

A small Cloudflare Worker that sits in front of the CRM. It does two things:

- **Webhook:** passes everything Meta sends to `/webhook` on to the CRM,
  unchanged, and gives Meta the CRM's own answer. If the CRM is down, Meta gets
  an error and sends the message again later. The worker stores nothing.
- **Timer:** calls the CRM's automations job every minute and its flows job
  every 5 minutes.

## Deploy

Run these commands inside this folder (`cloudflare-worker`).

1. Deploy the CRM on Vercel first, with `AUTOMATION_CRON_SECRET` set there.
2. In `wrangler.jsonc`, set `CRM_URL` to the live CRM address, for example
   `https://crm.example.com`. Use `https` and the final address: one that
   redirects to another (such as to `www`) will not work. Vercel's Deployment
   Protection must not block it.
3. Sign in to Cloudflare: `npx wrangler login`
4. Deploy: `npx wrangler deploy`. It prints the worker's address.
5. Add the secret: `npx wrangler secret put AUTOMATION_CRON_SECRET`, then paste
   the same value as in Vercel. Until this is done the log shows
   "AUTOMATION_CRON_SECRET is not set".
6. In the Meta app, under WhatsApp > Configuration, set the callback URL to
   `https://<worker>.<account>.workers.dev/webhook` and the verify token to the
   one saved in the CRM's WhatsApp settings.

The timer can take up to 15 minutes to start after the first deploy. Errors are
in the Cloudflare dashboard, in the worker's logs. They show a status only,
never message contents or secrets.

## Without the worker

The CRM's direct address, `https://<crm>/api/whatsapp/webhook`, also works. If
the worker is ever removed, put that address in Meta instead. Something else
must then call `/api/automations/cron` and `/api/flows/cron` with the
`x-cron-secret` header, or waiting automations and old flows will stop moving.

## Test

`npm test` runs the worker against a fake CRM on this computer. For
`npx wrangler dev`, put local values in `.dev.vars`; git ignores that file.
