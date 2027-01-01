# Give your AI assistant a phone number and an email inbox

[![Hail skill review on Tessl](https://img.shields.io/endpoint?url=https%3A%2F%2Fapi.tessl.io%2Fv1%2Fbadges%2Fhail-hq%2Fhail)](https://tessl.io/registry/hail-hq/hail)

Get phone numbers in **120+ countries** and an email inbox for your AI assistant.
Call, text, and email in both directions. Building an app? Add AI calls, email,
and SMS with one API.

This repository contains the official [Hail skill](skills/hail/SKILL.md) for AI
assistants and coding agents. It guides an assistant through connecting to Hail,
setting up a number or inbox, answering incoming calls, texts, and email, sending
messages, and reading conversations and delivery events.

Connect numbers and inboxes to a Hail agent that answers incoming calls, texts,
and email. Or use the API and signed webhooks to connect your own
assistant or application.

## What your assistant can set up

Through MCP, your assistant can:

- Find and provision phone numbers across Hail's 120+ country coverage, using
  live quotes to check availability, channel capabilities, prices, and paperwork.
- Send you to the console page for a number or US texting registration, then
  follow the carrier review and buy the number once it is approved.
- Create a Hail agent with instructions, greeting, language and voice settings,
  limits, and handover contacts. Route numbers to it for calls and texts, and
  inboxes for email replies.
- Make calls, send texts and email, read incoming messages and attachments,
  manage contacts, and inspect transcripts, delivery events, and email statistics.

Purchases need the user's authorization and any
required credits. Carrier approval and inventory determine what is available;
not every country supports every number type or channel.

You can also connect your own application through signed webhooks. Configure
subscriptions in the console or through the REST API: the current MCP catalog
and the CLI have no webhook-management commands. After a phone call, the
`call.summarized` webhook sends the transcript and a short AI summary.
A Hail agent can also call any HTTPS API during calls, texts, and email
(HTTP tools), for example to find a free time in a calendar and book it.
Explicit email inbox/domain creation uses the console or REST API; MCP can list
identities and work with email. Use `route_email_domain` to connect an email
inbox to an email-enabled Hail agent. Use the default member scope unless the
user approves replies to outside senders.

## Use the skill

Read [SKILL.md](skills/hail/SKILL.md) and its linked references, or get the complete
standalone guide at [hail.so/skill.md](https://hail.so/skill.md).

For a client that supports Agent Skills:

```bash
git clone https://github.com/hail-hq/skills.git hail-skills
```

Install the whole `hail-skills/skills/hail` folder, including `references/`,
in your client's skill directory. Follow the client's instructions for the
directory location. Update installed copies when
new versions are published; a local installation is a snapshot.

## Connect your assistant or app

- [Console](https://hail.so/console): set up your account, numbers, inbox, and agents.
- [MCP](https://hail.so/mcp): connect an assistant using OAuth.
- [API documentation](https://hail.so/docs): build calls, texts, and email into your app.
- [CLI](https://hail.so/docs/cli): work from the terminal; install with `brew install hail-hq/tap/hail`.

For REST examples, use an existing `HAIL_API_KEY`. Create a new account only
when needed. The skill includes optional assistant-led signup and account
recovery instructions. Keep API keys and account claim links out of Git.

## Setup and pricing

Pro and Business include call hours. For occasional calls, you can use
Pay As You Go. If your assistant signs you up, use the claim link it gives
you to manage billing. Check [current pricing](https://hail.so/pricing) for
setup and monthly fees before buying a number.

You can test your agent in the browser before buying a number. For a trial
call to your own phone, verify it with a code.

SMS may require a dedicated number and carrier registration, which the
applicant files in the Hail console. Custom email domains need DNS verification.

## Keep the instructions current

The website's `lib/agent-skill-doc.ts` generates this repository's
compact `skills/hail/SKILL.md`, its task references, and the complete hosted
`hail.so/skill.md`. Maintainers update the generator,
export it into a task worktree of this repository, validate it, and
open linked PRs. Do not edit the generated skill or references independently.

Review this README and the entire skill when product positioning or platform
behavior changes. The website's publishing runbook and `AGENTS.md` define the
process. `scripts/check-api-contract.mjs` checks the skill's API examples
(methods, paths, query names, request fields) against the deployed API on each
PR here and every week, and against the new spec on each API PR in the hail
repository. Checks
detect drift, but people or coding agents still need to update and review the
instructions.

The website serves its local generator. This repository needs no website hosting
or Vercel project. GitHub updates do not automatically update an installed skill
or prove that a registry has refreshed its listing.

## Behavior checks

The four scenarios in `evals/` cover US number setup, member-only email replies,
recovery after a timed-out send, and existing-account recovery. They use synthetic
facts and produce review artifacts without contacting Hail. They need no live
credentials and do not send messages, buy numbers, or submit registrations.
Compare runs with and without the skill; report failures as well as successes.
These rehearsals do not prove live carrier approval, delivery, or agent replies.

## License

[GNU AGPLv3](LICENSE), matching the public Hail project's license.
