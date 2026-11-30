# Lumi: guided lessons and the AI helper

## Guided lessons (no API key needed)

Every Pearl plays as a coached lesson in Kid Mode (`/quest/pearl/<slug>`), spoken to the child:

| Step | What happens |
|---|---|
| Wonder | The hook as a question. The child guesses out loud first. |
| Coach | Lumi's kid-voice steps from the Pearl's `k:` list: *say* (Lumi explains), *do* (hands-on with things at home), *ask* (think and answer aloud). |
| Big idea | The concept, with the hands-on and drawing steps when the Pearl has no coach script yet. |
| Watch me | Lumi solves the first question and thinks out loud (worked example). |
| Try together | The next question. A miss gives the clue; "Help me think, Lumi" asks the AI for a Socratic nudge. A second miss shows the answer with the explanation. |
| On your own | The rest of the questions. |
| Teach it back | The child explains the idea to a grown-up, a toy or the mirror. |
| Feelings | The 5-smiley check. Score (first try 1, after a hint ½, shown 0) and mood go to the adaptive engine. |

Reviews (`?review=1`) skip straight to a reminder of the idea and the review questions.

Authoring coach steps in YAML (validated: 3–8 steps, at least one `do:` or `ask:`, spoken *to* the child):

```yaml
k: ["Let's be Captain Bundle's helpers!", "do: Count out 10 beans into a cup…", "ask: How many full cups did you make?"]
```

## The AI helper (Claude)

Two modes, both off until a parent turns them on per child in **Mission Control → Lumi**:

- **Ask Lumi**: a curiosity chat (button on every Kid Mode screen), with voice input and read-aloud where the device supports them.
- **Help me think**: coaching inside a lesson. Lumi gets the question and the answer, but is told never to say the answer.

### Setup

1. Create an API key at console.anthropic.com.
2. In Vercel → Project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` (and `LUMI_FAMILY_CODE` if devices use the app without a Supabase login). Redeploy.
3. In Mission Control → Lumi, turn Lumi on for the child. On a device without a login, enter the family code once.

The key is read only by `src/app/api/lumi/route.ts` on the server. It never reaches the browser.

### Models

- Screening: `claude-haiku-5-5`, low effort, structured output (one label per message).
- Answers: `claude-opus-5-5`, low effort, streamed. Server-side fallbacks are on (`fallbacks: "default"`), so if the model declines a request it is retried on Anthropic's recommended fallback model inside the same call; if the whole chain declines, the child gets the kind "ask a grown-up" message.

### Guardrails, in order

1. **Who can call**: a signed-in family (Supabase token) or the family code. Anyone else gets 401, so the key can't be used by strangers who find the URL.
2. **Limits**: the parent's daily question limit (in the app), plus server ceilings of 8 a minute and 120 a day.
3. **Local checks before anything leaves the server**: messages over 400 characters are refused; crisis words (self-harm, being hurt, unsafe adult contact) get a fixed caring reply and a flag; personal details (email, phone, street address, links, full name, school, passwords) are blocked with a "keep it private" reply.
4. **Screening**: every message is labelled ok, sensitive, off limits, safety concern or personal info. Off limits, safety concern and personal info never reach the answering model. Sensitive gets a short, gentle answer and a nudge to talk to a grown-up. If screening fails, the child gets "Lumi is resting" (fail closed).
5. **The answer's instructions** (`systemPrompt` in `src/lib/lumi/safety.ts`): reading level from age and grade; says it's a computer helper; never asks for personal details or secrets; no links, meetings, purchases or contact; safe home activities only, with a grown-up for heat or tools; no romance, violence, drugs or dangerous experiments; gentle, balanced answers on big topics; send medical or emotional crises to a grown-up; refuses role-play or "ignore your rules".
6. **What the child sees**: plain text only (links and markdown stripped).
7. **Parent log**: every question and answer is saved for the parent (Supabase `lumi_messages`, or this device in local mode), with flagged ones highlighted until marked read.

Only the child's age and grade are sent with a question, never their name.
