# Exam Runway: an open agentic website

Exam Runway turns an exam date and a topic list into a day-by-day study plan with spaced reviews (1, 3 and 7 days after the first study, plus a final check). This is the **open agentic web** version: the page has an assistant that runs in the visitor's browser, on the visitor's own LLM key, and fills in and builds the plan by calling the page's own functions. The host pays for no model calls.

Built for the Open Agentic Web Challenge, following the [Cognizant agentic-web spec](https://github.com/cognizant-ai-labs/agentic-web) and its `agentify-website` skill. A plain version without the assistant (same planner) is at https://github.com/niki4on/exam-runway.

- Live site: https://niki4on.github.io/exam-runway-agentic/
- Agent network (public JSON): `exam_runway.network.json`, manifest `agent-manifest.json`, discovery files in `.well-known/`, bridge in `bridge/`.
- Runtime: `runtime/` is the unchanged browser runtime from the skill (Apache-2.0, see `runtime/LICENSE.txt`). Nothing else is third-party.

## What the assistant does
One front agent, six actions on the page object `App.page` (the page's own button calls the same methods):

| Action | Effect | What it does |
| --- | --- | --- |
| `get_planner_state` | read | today, form values, topics, plan, progress |
| `preview_plan` | read | what-if plan, changes nothing; also shared with other agent sites through `bridge/` |
| `set_exam_details` | write | exam name, date, minutes per day, study days per week |
| `set_topics` | write | topic list with hours |
| `make_plan` | write | build the plan from the form |
| `mark_session` | write | tick or untick a session |

All writes are visible on the page and can be edited there. There is no irreversible action.

## Other agent sites can call it
`preview_plan` is shared through the action bridge. Any agentic site (a school, a course page) can call the network `https://niki4on.github.io/exam-runway-agentic/exam_runway` and get a plan for an exam date and topics. It reads no visitor data.

## For judges: how the key works
The site ships **no API key**, and the host never pays for model calls. The assistant needs a key that the visitor provides in **AI model settings**: paste an own key (Otari, OpenRouter, Groq, Google AI Studio, OpenAI or any OpenAI-compatible provider), or use **Connect with OpenRouter** / **Connect with Otari**, which approve a key for this site without copying it. The key stays in the visitor's browser (localStorage for this origin; on localhost also a cookie) and is sent only to the chosen provider. Without a key the page still works fully: form, plan, ticks, calendar export. Hackathon registrants can also claim free Otari credits (see the challenge README).

## Try it
1. Open the live site, open **AI model settings**, pick a provider and paste your own key (or use Connect with OpenRouter / Otari).
2. Ask: "My biology exam is on 2027-01-25. Topics: cells 2h, genetics 3h, ecology 1h. 60 minutes a day, 5 days a week. Make my plan."
3. The form and the plan on the page fill in.

The page works without the assistant and without any key.

## Verified
- `node --test "tests/*.test.mjs"`: 6 tests (network valid and grounded, front agent offered all six tools, read/set/plan/tick through the page object, refusals change nothing, preview leaves the page alone, shared preview).
- `node skills/agentify-website/scripts/build_network.mjs exam_runway.hocon --manifest agent-manifest.json --check` passes.
- Live run in a browser through the real runtime with an OpenAI-compatible model (GLM-5.4 through a local forwarder, because no Otari key was available): one request filled the form, set topics and built a 15-day plan in 4 model calls.

## Honest limits
- Not yet tried with hosted Otari or with a partner agent site, only with the model above.
- `write` actions run without a dialog in this runtime version (spec 3.1 asks to show them first). They only change the visible form and plan.
- The review gaps (1, 3, 7 days) are a rule of thumb, not tuned on data. There are no users yet.
- The network file, including its instructions, is public.

## Run locally
```
node skills/agentify-website/scripts/serve_site.mjs . --port 8080
```
(the serve script is in the Cognizant repo's skill; any static server also works for the page, but other agent sites need the CORS headers that script sends).

Licence: MIT for this site. Runtime under its own licence.

## Hosting note
GitHub Pages cannot set custom headers, so `runtime/sandbox-worker.js` is served without the recommended `Content-Security-Policy` from the skill's hosting guide. Pages does send `Access-Control-Allow-Origin: *`, which other agent sites need. On Netlify or Apache, add the headers from `references/bundle_and_hosting.md` of the skill.
