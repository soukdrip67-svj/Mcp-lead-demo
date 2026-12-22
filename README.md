# Dubai Lead Agent MCP v2.0 (sample work)

**Convenience first.** One messy lead in, one ready-to-act packet out.
Fictional sample properties, no real customer data, not deployed, nothing sends.

## 30-second start
```
npm run demo     # no arguments, no config, no API keys
npm test
npm start        # MCP server over stdio
```

## The one tool you need: `handle_lead`
Pass whatever you have, exactly as a human would say it:

```json
{"name":"Sara","phone":"+9715...","budget":"1.8m","area":"downtown","beds":"2BR","timeline":"next month","finance":"pre-approved"}
```

One call returns: duplicate check, score + tier with reasons, top matches
(or an honest "no match — do not force one"), a WhatsApp draft, a CRM
payload, viewing slots, the exact questions to ask next, and the next action.
Draft only. Nothing sends, nothing writes without human approval.

Messy input is normalised for you: `1.8m` / `AED 1,800,000` / `1.8` all mean
AED 1.8M; `2BR` / `studio`; `next month` / `2 weeks` / `asap`;
`downtown` / `marina` / `jvc` resolve to full area names.
Partial leads still work — the packet tells you what to ask next.

## Add it to your MCP client
```json
{
  "mcpServers": {
    "dubai-lead-agent": {
      "command": "node",
      "args": ["/absolute/path/to/lead-agent-mcp-v2/mcp-server.mjs"]
    }
  }
}
```
No environment variables. `quick_start` and `health_check` explain the rest
from inside the server.

## Feels like production, because it runs like production
Like an RTA counter: every lead gets a **token** (KRP-1001), a **stage**
(received → qualified → matched → awaiting approval → closed), an **SLA
clock** (hot = 5 minutes) and a place in the queue. State persists to disk,
duplicate leads return the same token instead of creating a second record,
and every intake and approval lands in an audit log.

```
npm run api        # dashboard + REST API + WhatsApp webhook on :8787
npm run demo:real  # token, SLA, approval, queue, in the terminal
```
POST /lead · GET /leads · GET /lead/KRP-1001 · POST /lead/KRP-1001/approve
POST /webhook/whatsapp with free text: "budget 1.8m downtown 2br next month"
Human approval is the only door out; approvals are idempotent and audited.
Dispatches are simulated and labelled in sample mode — each one marks the
exact spot a real WhatsApp/CRM/calendar API call plugs in.

## Everything else, when you want control
Granular tools: discover_schema, search_properties, get_property,
check_duplicate, qualify_lead, match_properties, draft_follow_up,
book_viewing, update_crm, market_snapshot, handoff_packet, daily_brief.
Writes (book_viewing, update_crm) require `approved=true`. Drafts never send.
Worker shape in worker.js: POST /lead, GET /search, GET /market.

## Scoring (standard, fixed 2026-12-22)
Timeline 30 + Finance 20 + Affordability 30 + Inventory fit 20.
Affordability is budget vs the target price for the exact area + bedrooms,
squared, so the same budget scores lower for a larger home. Timelines over
365 days are always nurture; over 180 days cannot be hot. Matches under 50%
are flagged no honest match instead of forcing a property.

## Why it is built this way
Patterns borrowed from HubSpot/Salesforce MCP (schema-first, permission
tiers, write confirmation), Follow Up Boss (dedupe before create),
Rechat Lucy/BoldTrail (draft-and-approve, daily brief) and
Structurely/Ylopo/Sierra (speed-to-lead, handoff packet) — then wrapped so
nobody has to learn any of that to get value in one call. No public
developer MCP was found for Sobha/Emaar/Azizi (Dec 2026); this shows the
layer none of them expose.

## Honest limits
Deterministic scoring, sample dataset, in-memory state, no external APIs,
no WhatsApp/CRM/calendar actually connected. Production would add OAuth,
webhook signatures, persistent storage, a real inventory feed, CRM push,
WhatsApp Business API with human approval, audit persistence and PDPL
consent handling. Those are the parts I want to learn on the job, on real
systems.
