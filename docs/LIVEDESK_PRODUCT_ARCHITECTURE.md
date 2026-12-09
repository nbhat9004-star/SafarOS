# SafarOS LiveDesk — product and integration architecture

## Product boundary

LiveDesk is the agency-facing omnichannel contact-centre workspace. It is a first-class SafarOS module, but its messaging connections are independently owned by each agency. SafarOS supplies and operates the software and technical integration; it does not require agencies to share one platform-owned WhatsApp number.

The existing Super Admin WhatsApp Hub is a separate platform-operations/health surface. It must not be repurposed as the agency agent workspace.

## WhatsApp connection model: Bring Your Own WhatsApp Business Account

- Each agency connects its own WhatsApp Business Account (WABA) and phone number through Meta's official Embedded Signup / Cloud API onboarding.
- The agency remains the owner/admin of its Meta Business assets, WABA, phone number, templates and customer relationship.
- SafarOS stores only the minimum connection metadata and encrypted credentials needed to operate the integration. Secrets must never be exposed to browser clients, logs, analytics or other tenants.
- Every webhook event must resolve the connected phone-number ID to one agency-owned connection on the server. Never trust an agency ID supplied in a webhook payload.
- Every conversation, contact, message, assignment, template reference and agent action must be tenant-scoped and authorized server-side.
- Disconnecting an agency must revoke/disable its connection without affecting another agency's connection or shared platform webhook infrastructure.
- Meta messaging rules, approved templates, quality limits, opt-in requirements and conversation windows remain applicable. WhatsApp message charges are separate from SafarOS subscription charges unless a future commercial agreement explicitly says otherwise.

## Planned LiveDesk workspace

The current agency navigation is being rebranded while retaining existing route identifiers and behavior:
- Unified Inbox
- Conversations
- Templates
- Activity

Future increments should add, only when backed by working routes and APIs:
- Agents and teams, availability and role permissions
- Assignment queues, manual transfer and supervisor escalation
- Supervisor live monitor and operational metrics
- WhatsApp Connections and onboarding status
- Website live chat and other approved channels
- AI-assisted replies, translation and conversation summaries
- SLA, response-time, resolution and customer-satisfaction reporting

Do not add navigation entries that lead to placeholder or nonfunctional screens.

## Integration boundaries

- CRM and bookings may provide contextual links or optional read-only customer/booking context, but LiveDesk must continue to operate if an agency does not use those SafarOS modules.
- Booking notifications may call a documented messaging service/API, but must not bypass the agency's connected account, consent state, template rules or tenant boundary.
- Keep the platform's Meta App credentials separate from each agency's WhatsApp Business credentials.
- Keep platform Super Admin connection-health monitoring read-only and separate from agency message content and agent operations.

## Delivery and safety

1. Audit the existing WhatsApp Cloud API draft work and current main branch before reusing code.
2. Preserve existing route IDs, data, webhook behavior and credentials; no destructive migration or credential rotation as part of a navigation rebrand.
3. Implement LiveDesk capabilities incrementally behind tenant-scoped authorization and feature flags where appropriate.
4. Validate inbound webhook signature/idempotency, outbound delivery, template handling, disconnection, cross-tenant isolation and existing booking/CRM regressions.
5. Keep all changes on a feature branch and review via pull request. Do not merge or deploy to production until build, preview and functional checks pass.
