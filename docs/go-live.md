# Going live

Follow the steps in order. Each step says who does it:

- **Owner**: needs your own sign-in, payment or phone. Nobody else should do it.
- **Developer**: works in the code or a terminal.

**Keep secrets out of the repo and out of chat.** The GitHub repo is public, so
anyone can read every file in it. Keys, tokens and passwords go only into the
Vercel, Cloudflare, Supabase and CRM screens named below. Keep your own copy in
a password manager. If a secret ever leaks, replace it where it was created.

## What it costs

| Service                        | Plan                                                          | Price                                                                          |
| ------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Vercel (runs the CRM)          | Pro. The free Hobby plan is not allowed for a business.       | $20 a month, including $20 of usage                                            |
| Supabase (database)            | Free is enough to test. Use Pro once real customers write in. | Free, or from $25 a month                                                      |
| Cloudflare (webhook and timer) | Workers Free                                                  | Free up to 100,000 requests a day                                              |
| Meta (WhatsApp)                | Pay per message                                               | First 1,000 replies a month per number are free; template messages are charged |

Supabase Free pauses a project after about a week of low use, holds 500 MB of
data and 1 GB of files, and has no backups you can download. While it is
paused, the CRM is down.

## 1. Put the code on GitHub

**Developer.** Push the code to the `main` branch of `rajwadapp/whatsapp-crm`.
Check first that no `.env` file is included. Vercel has nothing to import until
this is done.

## 2. Create the database (Supabase)

1. **Owner.** Sign up at [supabase.com](https://supabase.com) with the email you
   will also use for the CRM. Create a project in the region **South Asia
   (Mumbai)**. The region cannot be changed later. Save the database password
   in your password manager.
2. **Developer, with the owner signed in.** In a terminal, inside the CRM
   folder, run these one at a time:

   ```bash
   npx supabase login
   npx supabase link
   npx supabase db push --remote
   ```

   The first opens the browser to sign in. The second asks which project: pick
   the new one. The third lists the database files and asks before running them.
   If it asks for the database password, type it in the terminal only. If it
   stops with an error, keep the message and stop there.

   This creates every table, file bucket and extension, so there is nothing
   else to set up by hand. Numbers 050 and 056 do not exist; that is fine.
   Do not paste the files into Supabase's SQL editor as well, or later updates
   will fail.

## 3. Create the Meta app

**Owner.** You need two values from it before the CRM can go online.

1. Go to [developers.facebook.com](https://developers.facebook.com), click
   **Create app**, and choose **Connect with customers through WhatsApp**.
   Attach your business portfolio.
2. Open **App settings > Basic**. Keep this page open: the next step needs the
   **App ID** and the **App secret**.

## 4. Put the CRM online (Vercel)

1. **Owner.** Sign up at [vercel.com](https://vercel.com) with GitHub and choose
   the **Pro** plan.
2. **Owner.** Click **Add New > Project** and import `rajwadapp/whatsapp-crm`.
   If it is not listed, use **Adjust GitHub App Permissions**. Leave the build
   settings as they are.
3. **Owner.** Before you click Deploy, add these environment variables. Choose
   **Production** only. Where the table says secret, choose the type **Secret**.

   | Name                            | Where the value comes from                               | Secret? |
   | ------------------------------- | -------------------------------------------------------- | ------- |
   | `NEXT_PUBLIC_SUPABASE_URL`      | Supabase, **Connect** button: the project URL            | No      |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase, **Settings > API Keys**: the _publishable_ key | No      |
   | `SUPABASE_SERVICE_ROLE_KEY`     | Same page: the _secret_ key                              | **Yes** |
   | `ENCRYPTION_KEY`                | Make one with the command below                          | **Yes** |
   | `AUTOMATION_CRON_SECRET`        | Run the command again for a second value                 | **Yes** |
   | `META_APP_SECRET`               | Meta, **App settings > Basic**                           | **Yes** |
   | `META_APP_ID`                   | Same Meta page                                           | No      |
   | `META_API_VERSION`              | Type `v27.0`                                             | No      |

   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Save both generated values in your password manager. If `ENCRYPTION_KEY` is
   lost or changed, the CRM can no longer read the saved WhatsApp token.

4. **Owner.** Click **Deploy**. When it finishes, note the live address on the
   project page, such as `https://whatsapp-crm.vercel.app`, or add your own
   domain under **Settings > Domains**. Use that address, not the longer one
   with random letters: visitors cannot open that one.
5. **Owner.** Add one more variable, `NEXT_PUBLIC_SITE_URL`, set to the live
   address with no `/` at the end.
6. **Owner.** Open **Settings > Functions > Function Regions** and select only
   **Mumbai (bom1)**. The default is in the USA, far from the database.
7. **Owner.** Open **Deployments** and redeploy the latest one. Variables and
   region changes only take effect in a new deployment. Names that start with
   `NEXT_PUBLIC_` are built into the pages, so they always need one.
8. Open `https://<your CRM>/api/health`. It should show `"status":"ok"`.

All other names in `.env.example` are optional.

## 5. Create your login, then close sign-ups

1. **Owner.** In Supabase, open **Authentication > URL Configuration**. Set
   **Site URL** to the live address, and add `https://<your CRM>/**` under
   **Redirect URLs**.
2. **Owner.** Open `https://<your CRM>/signup` and register with the **same
   email as your Supabase account**. Supabase's built-in email only reaches
   members of your Supabase team, and sends 2 emails an hour. Click the link in
   the email, in the same browser.
3. **Owner. Do not skip this.** Until now, anyone on the internet could create
   an account on your CRM. They would get their own empty workspace, not your
   chats, but they do not belong there. In Supabase, open **Authentication >
   Sign In / Providers** and turn off **Allow new users to sign up**.
4. Check it: open `/signup` in a private window and try another email. It must
   be refused.

**Adding staff later.** With sign-ups closed, an invite link cannot create a new
login. So create the login first: in Supabase, **Authentication > Users > Add
user > Create new user**, set a password and confirm the email there. Then in
the CRM, open **Settings > Team members > Invite member** and send them the
link. They sign in, not sign up, and accept.

For "forgot password" emails to reach staff, set up your own email sender in
Supabase under **Authentication > SMTP**. More in
[auth-emails.md](./auth-emails.md).

## 6. Start the Cloudflare worker

The worker passes WhatsApp messages to the CRM and runs its timer every minute.

1. **Owner.** Create a free account at
   [cloudflare.com](https://www.cloudflare.com).
2. **Developer.** In `cloudflare-worker/wrangler.jsonc`, set `CRM_URL` to the
   live address. This is not a secret.
3. **Developer, with the owner signed in.** Inside `cloudflare-worker`, run:

   ```bash
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put AUTOMATION_CRON_SECRET
   ```

   The last command asks for the value. Paste the same one you gave Vercel.

4. Note the address it prints. Your webhook address is that plus `/webhook`:
   `https://<worker>.<account>.workers.dev/webhook`.

## 7. Connect WhatsApp (Meta)

Start with the free test number Meta gives you. Your shop's own number comes in
step 9.

Meta is renaming things. The "WhatsApp Business Account ID" may now be called
the **Messaging account ID**. It is the same number.

1. **Owner.** In the Meta app, open **API Setup**. Note the **Phone number ID**
   and the **WhatsApp Business Account ID**. The phone number ID is a long
   number, not the phone number itself.
2. **Owner.** Make a permanent token in
   [Business settings](https://business.facebook.com/settings) > **System
   users**:
   - Add a system user with the role **Admin**.
   - Click **Assign assets**. Give it full control of the app, of the WhatsApp
     account and, if it is listed, of the Messaging account.
   - Click **Generate token**, choose the app, and set the expiry to **Never**
     if offered. Otherwise note the date and make a new token before it.
   - Tick `business_management`, `whatsapp_business_management` and
     `whatsapp_business_messaging`.
   - Do not use the token from API Setup. It stops working within hours.
3. **Owner.** In the CRM, open **Settings > WhatsApp** and fill in:

   | Field in the CRM             | Value                                                 |
   | ---------------------------- | ----------------------------------------------------- |
   | Phone Number ID              | From step 1                                           |
   | WhatsApp Business Account ID | From step 1                                           |
   | Permanent Access Token       | From step 2                                           |
   | Webhook Verify Token         | Make up a long phrase. You need it again in step 4.   |
   | Two-step verification PIN    | Test number: leave it empty. Real number: see step 9. |

   Click **Save Configuration**. Do this before step 4, because Meta checks the
   verify token against the one saved here. Saving also subscribes your
   WhatsApp account to the app.

4. **Owner.** In the Meta app, open **Use cases > Customize > Configuration**
   (older apps: **WhatsApp > Configuration**) and enter:
   - **Callback URL**: the worker address from step 6, ending in `/webhook`.
     The CRM's settings page shows its own direct address instead. Ignore it
     and use the worker's.
   - **Verify token**: the phrase from step 3.

   Click **Verify and save**. The CRM never sets this address for you.

5. **Owner.** In the list of webhook fields, subscribe to `messages`,
   `message_template_status_update`, `message_template_quality_update` and
   `message_template_components_update`.

## 8. Send a test message

1. In the Meta app's **API Setup**, add your own phone under **To** and send
   yourself the sample message.
2. From your phone, send "Hi" to the business number. It should appear in the
   CRM **Inbox** within a few seconds.
3. Reply from the CRM and check that it reaches your phone.

If nothing arrives, check in this order:

| What you see                                 | Likely cause                                                                                                        |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Meta refuses the callback URL                | The CRM form was not saved first, the verify token differs, or `CRM_URL` is wrong                                   |
| Error 401 in the Vercel logs for the webhook | `META_APP_SECRET` is not this app's secret                                                                          |
| Nothing in the Vercel logs                   | The `messages` field is not subscribed, or the app is not published (step 9)                                        |
| The CRM says "Not registered"                | Normal for a test number until its first message arrives. For a real number: enter the token and PIN and save again |

More help:
[whatsapp-connection-troubleshooting.md](./whatsapp-connection-troubleshooting.md).

## 9. Switch to your shop's number

**Read this first.** If the number is already on the WhatsApp or WhatsApp
Business app, connecting it this way means deleting that account in the app.
**The chat history is lost and the app stops working for that number.** A new
number avoids this.

1. **Owner.** Add the number in Meta's **WhatsApp Manager** and verify it with
   the code Meta sends.
2. **Owner.** In **API Setup**, choose the number under **From**. Note its Phone
   number ID and the account ID. Both can differ from the test ones. If the
   account is a different one, assign it to your system user as in step 7.
3. **Owner.** In the CRM, open **Settings > WhatsApp**. Replace both IDs, enter
   the token again, and enter a 6-digit PIN:
   - If the number already has a two-step PIN, use that one.
   - If not, choose any 6 digits and save them in your password manager.

   Do not leave the PIN empty, or the number will not be registered. Meta allows
   only 10 tries in 72 hours. The callback URL and verify token stay the same.

4. **Owner.** Add a payment method in Meta's **Billing Hub**. Without one, Meta
   stops delivering your replies after the 1,000 free ones each month.
5. **Owner.** If the Meta app shows as unpublished or in development mode,
   publish it.
6. Repeat the test in step 8 with the real number, from a phone that is not
   listed in the Meta app.

## 10. Turn on automations

1. **Owner.** In the CRM, open **Automations** and click **Add shop pack**. It
   adds 12 ready-written automations, all paused, and 9 message templates as
   drafts. Read each one and replace the `[your ...]` parts. Turn on "STOP: no
   more offers" first, and "Price by code", "Delivery and COD", "Size help for
   bangles", "Order help" and "Talk to us" together: they hand questions to each
   other. In **Settings > Templates**, use **Edit and send for approval** on the
   drafts you want.
   - "Shop closed reply": check the hours. The time zone is **Asia/Kolkata**.
2. Test the timer: make an automation with a 1-minute **Wait** and then a
   message, and set it off from your phone. The message should follow within
   about two minutes. The timer can take 15 minutes to start after the first
   worker deploy. If it never comes, look at the worker's logs in Cloudflare:
   status 401 means the two `AUTOMATION_CRON_SECRET` values differ.
3. Turn on the rest one at a time, and send a test message after each.

## After going live

- New code pushed to `main` goes live on Vercel by itself. New database files do
  not: run `npx supabase db push --remote` first. The worker is separate too: run
  `npx wrangler deploy` again when its folder changes.
- If the live address changes, update `NEXT_PUBLIC_SITE_URL`, the Supabase URLs
  and the worker's `CRM_URL`.
