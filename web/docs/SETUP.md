# Going live: setup checklist

Everything runs without keys locally. In production you connect five services.
Budget about two hours. Do them in this order.

## 1. Hosting + database (Vercel + Neon)

1. Push this repo to GitHub, then **Vercel → Add New Project → import it**.
   Set **Root Directory = `web`**.
2. In the Vercel project: **Storage → Create → Neon Postgres**. It adds `DATABASE_URL`.
3. Add the environment variables from `.env.example`:
   - `NEXT_PUBLIC_SITE_URL` (e.g. `https://rawplanetexperiences.com`)
   - `ADMIN_EMAILS` (optional): who may sign in to `/admin`, comma-separated. Defaults to `alex@rawplanetexperiences.com`.
   - `ADMIN_PASSWORD` (long passphrase): the **first sign-in** password. It works with an admin email only until that
     person sets their own password, so it can be deleted afterwards. See "Admin sign-in" below.
   - `AUTH_SECRET` (`openssl rand -base64 32`)
   - `CRON_SECRET` (`openssl rand -base64 32`)
4. Create the tables and load the experiences and reviews, once from your laptop:
   ```bash
   cd web
   DATABASE_URL="postgres://…" npm run db:migrate
   DATABASE_URL="postgres://…" npm run db:seed      # no --demo in production
   ```
   Run `npm run db:migrate` again after any future schema change.
5. Add your domain under **Settings → Domains**.
   - **Visitor stats:** open the project's **Analytics** tab and click **Enable**. The site already includes Vercel Web
     Analytics (cookieless; private booking links are never reported), so numbers appear after the next deploy.
6. **Cron:** the live site is pinged every 10 minutes by a cron-job.org job ("Raw Planet automations"), set up at
   launch. `.github/workflows/cron.yml` is only a backup: GitHub runs its "every 10 minutes" schedule a few times a
   day at best. If `CRON_SECRET` is ever changed, change it in three places: Vercel, the cron-job.org job's
   `Authorization` header, and the GitHub Actions secret.
   To set it up from scratch: `vercel.json` runs `/api/cron/run` once a day, because Vercel's free
   (Hobby) plan rejects anything more frequent. For every 10 minutes, either use
   Pro and set `*/10 * * * *`, or create a free
   job at cron-job.org that calls
   `GET https://YOUR-DOMAIN/api/cron/run` every 10 minutes with header
   `Authorization: Bearer <CRON_SECRET>`.

### Admin sign-in

- Sign in at `/admin/login` with an admin email and password.
- **First time / forgot it:** click **Forgot password?**, enter the email, and open the link that arrives (valid 60
  minutes, single use). That needs email sending (step 4) to be working. Until then, the admin email plus
  `ADMIN_PASSWORD` gets you in.
- **Change it:** Admin → Settings → Account. Changing or resetting a password signs that person out on every other device,
  so do that if a phone is lost. Rotating `AUTH_SECRET` signs everyone out.
- **Locked out with email down:** from a laptop, `DATABASE_URL="postgres://…" npm run admin:password -- alex@rawplanetexperiences.com`
  sets a password straight in the database.
- **Temporary test login:** `DATABASE_URL="postgres://…" npm run admin:password -- --test-login someone@example.com`
  creates a throwaway login that needs no `ADMIN_EMAILS` entry and never receives reset emails. Settings shows a
  "Test login active" warning until it is removed (Admin → Settings → Account → Remove, or the same command with `--remove`).
- Passwords are stored hashed (scrypt) in the database, never in the hosting environment.

## 2. Payments (Stripe)

1. Create or activate the Stripe account for Raw Planet Media LLC.
2. **Developers → API keys**: copy the secret key into `STRIPE_SECRET_KEY`.
   Use the test key first (`sk_test_…`), and the live key (`sk_live_…`) once you've tested.
3. **Developers → Webhooks → Add endpoint**:
   - URL: `https://YOUR-DOMAIN/api/webhooks/stripe`
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
     `checkout.session.expired`, `charge.refunded`
   - Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
4. **Settings → Branding**: logo and brick red `#B8482E`. Apple Pay, Google Pay and
   Link turn on automatically in Checkout.
5. Test with card `4242 4242 4242 4242`, any future date, any CVC.
6. Once the live key is in, test with real money on a $5 booking instead of a full-price one:
   `DATABASE_URL="postgres://…" npm run checkout:test -- create` adds a "Checkout test" experience and prints
   its booking link. It is bookable only from that link; no page, menu or sitemap lists it. Book it, check the
   emails and the Stripe dashboard, cancel from the "Change or cancel" link to see the refund, then run the same
   command with `remove` to delete it and its bookings. `status` lists what was booked.

## 3. One calendar for everything (Google + Airbnb)

This is what prevents double bookings between the website and Airbnb. Your Google
Calendar is the one shared calendar.

```
Airbnb Experiences ⇄ Google Calendar ⇄ rawplanetexperiences.com
```

**Google Calendar → website** (the website never offers a time you're busy)
1. In Google Calendar: **Settings → [your calendar] → Integrate calendar** → copy the
   **Secret address in iCal format**.
2. Paste it into **Admin → Availability → Add a calendar**, then press **Connect**.
3. The website re-reads it every 10 minutes and blocks every time marked **Busy**.

**Website → Google Calendar** (see website bookings on your phone)
1. Copy the link under **Admin → Availability → See bookings in your own calendar**.
2. In Google Calendar: **Other calendars → + → From URL** → paste it.
   Google refreshes subscribed calendars only every few hours, so this is for
   viewing; the website itself is what stops two guests booking the same time.

**Airbnb Experiences**
1. Airbnb → **Calendar → Connect calendars → Google** → choose the same Google account.
2. Airbnb bookings now appear on your Google Calendar (and so block the website),
   and Google events marked **Busy** block those times on Airbnb.
3. For an extra safety net, also paste Airbnb's calendar export link into
   **Admin → Availability → Add a calendar**.

**Viator** has no calendar sync for small operators. When a Viator booking comes in,
either:
- go to **Admin → Availability → Block time** (fastest), or
- log it under **Admin → Bookings → New** with source "Viator", so it also shows in your reports.

If Viator volume grows, a channel manager like Bókun connects Viator and Airbnb. Its
iCal export can be added under **Admin → Availability → Add a calendar**.

**Check it works:** add a Busy event to Google Calendar, press **Sync now** under
Admin → Availability, and confirm the website no longer offers that time.

## 4. Email (Resend)

1. Sign up at resend.com, then **Domains → Add** `rawplanetexperiences.com`.
2. Add the DNS records it shows (SPF, DKIM) at your domain registrar and wait for "Verified".
3. **API Keys → Create**: put it in `RESEND_API_KEY`.
4. Set:
   - `EMAIL_FROM="Raw Planet Experiences <bookings@rawplanetexperiences.com>"`
   - `CONTACT_EMAIL` (where guest replies go)
   - `HOST_NOTIFICATION_EMAIL` (where your new-booking alerts go)
5. Make a test booking and check every email in **Admin → Emails**.

## 5. Spam protection (Cloudflare Turnstile)

A free, usually invisible check on the booking, gift card, waitlist, RSVP, contact and "find my booking" forms. Only suspicious visitors see a challenge.

1. Sign up at dash.cloudflare.com (free; the domain doesn't need to be on Cloudflare), then **Turnstile → Add widget**.
2. Hostnames: `rawplanetexperiences.com` (plus your `*.vercel.app` preview domain if you test there). Widget mode: **Managed**.
3. Put the **Site key** in `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and the **Secret key** in `TURNSTILE_SECRET_KEY`, then redeploy (the site key is baked in at build time).
4. Check **Admin → Settings** shows "Spam protection" as on, then make a test booking.

## 6. Final checks in the admin

- **Admin → Settings**: every integration card is green.
- **Admin → Experiences**: confirm prices, durations, the private address and arrival
  instructions. Untick "details to confirm" once the DJ and meditation details are final.
- **Admin → Settings → Calendar feed**: subscribe to the private feed URL on your phone
  to see all bookings with guest details.
- **Community:** set `MEETUP_GROUP_URL`, then add the biweekly meetups under
  **Admin → Events** ("Repeat every 2 weeks").
- Make one real booking with your own card on live keys, then cancel it from the
  manage link in the confirmation email. That proves payment, calendar sync, emails
  and automatic refunds end to end.
