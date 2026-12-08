# SafarOS instant demo access

This feature adds passwordless, WhatsApp-delivered access to a visitor-specific demo workspace.

## Visitor flow

1. The public landing-page form calls `POST /api/demo/request`.
2. SafarOS clones the seeded demo agency's sample records into a new tenant and creates a read-only `demo_viewer` user.
3. The API returns a short reference. The landing page opens WhatsApp with that reference in a pre-filled message.
4. After the visitor sends the message, the WhatsApp webhook matches the reference and sends a one-time link.
5. The visitor opens the link. `GET /api/demo/redeem` consumes the token, creates an HTTP-only SafarOS session cookie and redirects to `/dashboard`.

Demo workspaces expire after seven days. WhatsApp redemption links expire after 15 minutes and can be used once. Demo sessions are rejected after the workspace expiry. The `demo_viewer` role is read-only through SafarOS RBAC.

## Required Vercel environment variables

Set these on the SafarOS application deployment (the CRM deployment), not on the static landing-page deployment:

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | Existing SafarOS session signing secret; do not rotate as part of this feature |
| `MONGO_URL` (or existing supported MongoDB URI variable) | Existing SafarOS database connection |
| `DEMO_APP_BASE_URL` | Public CRM origin, e.g. `https://os.safarcurated.com` |
| `DEMO_LANDING_ORIGIN` | Exact public landing-page origin, e.g. `https://your-landing-domain.com` |
| `WHATSAPP_ACCESS_TOKEN` | WhatsApp Cloud API access token |
| `WHATSAPP_PHONE_NUMBER_ID` | WhatsApp Cloud API phone number ID for the SafarOS sender |
| `WHATSAPP_VERIFY_TOKEN` | Private string chosen for Meta webhook verification |
| `WHATSAPP_APP_SECRET` | Meta App Secret used to verify `X-Hub-Signature-256` |

Never put any of these secrets in the landing-page HTML or send them in chat.

## Meta webhook configuration

Configure the WhatsApp webhook callback URL as:

`https://os.safarcurated.com/api/webhooks/whatsapp`

Use the same value configured in `WHATSAPP_VERIFY_TOKEN` for webhook verification. Subscribe the app to the WhatsApp `messages` webhook field. Incoming user messages trigger a text reply; because the visitor initiates the WhatsApp conversation, this reply is sent within the customer-service window.

## Landing page

The companion landing-page branch changes the modal to call:

`https://os.safarcurated.com/api/demo/request`

The landing page then opens WhatsApp with the returned reference. Update that endpoint if the SafarOS application origin changes.

## Deployment and acceptance checks

Do not merge or deploy until these are completed:

- Confirm the template agency `demo-safaros-agency` is present and contains the sample records.
- Confirm the SafarOS Vercel environment variables above are set for the intended deployment environment.
- Verify the Meta callback and message subscription.
- Submit the form from the public landing-page origin.
- Confirm a unique agency is created and its records reference only its own agency ID.
- Send the WhatsApp pre-filled message and confirm the reply contains a one-time link.
- Open the link in a private browser and confirm it lands on the dashboard without login.
- Confirm a second redemption of the same link fails.
- Confirm the demo viewer cannot create, update, delete, send messages, manage integrations, invoke paid AI or trigger payments.
- Confirm expiry denies access.
- Confirm the normal CRM login and a non-demo agency remain unaffected.

The feature branches are intentionally separate from production. This change does not alter the CRM's public domain mapping.
