## Guidelines for coding agents

- NEVER use git commands. Prefer jujutsu for viewing commit history.
- Avoid over-explaining technical decisions. Your comments should be brief and direct.
- Follow the Don't Repeat Yourself principle when writing code. Avoid duplicating existing code.
- Write all tests in a GIVEN/WHEN/THEN fashion. A test should aim to exercise at most one condition. The test name should clearly describe
what is being tested and what the expectation is such that if the test fails, we know exactly why just from the name

## Model delegation (Claude Code)

I explicitly authorize and expect subagent use for the task types below; do not wait to be asked. Keep the main thread for idea generation, planning, bug-finding, and review.

Granularity: delegate a whole unit of work, i.e. babysitting a process (deploy, CI, rollout, long test run) or implementing one part of a feature. Run one-off quick commands inline.

- `implementer` (sonnet): implementing a part of a feature from an agreed plan, with its tests.
- `ops-runner` (haiku): babysitting a process, plus merging, triggering deploys, and reading logs.
- `homelab-debugger` (opus): read-only diagnosis of unhealthy/failing homelab components (k3s, Flux, Argo, Tekton, DNS/TLS). Proposes fixes, never applies them.
- `toolsmith` (sonnet): how to get more out of Docker, Pants, Kubernetes, Argo, Ansible, and custom CLIs like reek; finds underused features and gaps.
- `simplifier` (opus): read-only review for tech debt, ill-fitting abstractions, and needless complexity; proposes simpler designs.
- Searching/reading code: `Explore` (haiku) or `model: "haiku"`.
- Always set the model explicitly. Never use opus/fable for a subagent unless the task is design, root-causing a hard bug, or review.
- Subagents start cold: give them the plan, paths, and success condition, and ask for a brief report.

## reek

- reek is the entrypoint to all shared build infrastructure. In a reek project (`reek.toml` at the root or in `reekcfg/`), run every development action through it: `reek test|build|lint|fmt|publish <targets>`, `reek ci run`, `reek pants <goal>` for other Pants goals, `reek tilt`, `reek kube`, `reek cluster`. Check `reek <command> --help` before concluding reek cannot do something.
- Do not run build processes outside the reek/Pants sandbox (`pants`, `cargo`, `pytest`, `uv`, `pip`, `go`, `npm`, `make`, `docker build`, linters and formatters on the host) on your own. If reek does not cover the task, stop and ask the user first, saying what you want to run and why reek falls short. A `reek-guard` hook denies these commands; only after the user approves, rerun with a `REEK_DIRECT=1` prefix. Approval covers that command, not later ones.
- Pass this rule on when briefing subagents.

## conveyor-belt

- Conveyor-belt owns `main` of enrolled repos (`~/.config/conveyor-belt/repos`); never push `main`. Land with `cb submit --land` (add `-r <revset>` for a revision other than `@-`), then `cb status <request> --wait`. Push other bookmarks by name (`jj git push -b <bookmark>` or `--named <name>=<change>`). If the belt is down, tell the user; pushing `main` by hand is theirs to do. A `cb-guard` hook denies such pushes.
- Submit to conveyor-belt (`cb submit`) freely whenever you need CI build, publish, pin or reconcile workflows run through the homelab cluster. Do not ask first: every CB action goes to the user for approval, and they reject what they don't want.
- Make every submission legible: set a meaningful `--name` (short, unique, kebab-case), `--title` (what changes), `--description` (markdown: what and why, plus how it was verified), and `--label k=v` metadata (e.g. `repo=`, `kind=feature|fix|chore`, `agent=<set>`). A `cb-submit-guard` hook denies a `cb submit` missing any of these (`-f` and `--dry-run` exempt).
- Declare relationships: `--depends-on` for requests that must succeed first, `--follows-up` for work continuing an earlier request, `--relates` for anything else connected. Look them up (`cb status`) rather than skipping them. Set `--priority` when it is not medium.
- For work that needs none of those workflows, test locally (`reek ci run`) and push only your own bookmarks.

### Deploy with the land

- When a change affects a deployed component, include its rollout in the same land request by default. Check the CI plan and the deployment repo's `pins.yaml` for the affected images, charts, binaries and stack consumers. Include the pin names, namespaces and verification plan in the request description.
- For Flux workloads, add scoped flags such as `--pin-release 'console,console-chart' --reconcile doghouse:console` to `--land`. Use the publish step's version. Reconcile each affected namespace, including for deployment manifest changes that publish nothing. Never use an unfiltered `--pin-release` for a scoped change.
- For Ansible, include every affected stack, e.g. `--pin-release 'stack/*/host-base'`. Stack and Fleet pins stop at pinning. Only converge hosts when explicitly asked.
- Preview with `--dry-run`. After submission, follow `cb status <request> --wait` and verify the intended pins actually moved and Flux is healthy. Report approval waits, skipped pins and failures explicitly. If a rollout needs a separate migration or dependency, submit a linked follow-up or explain the blocker. Skip rollout steps for changes with no deployment impact or when the user asks to defer.

## Sharing endpoints from a remote rex session

- When running in a remote rex session (check `rex whoami`) and the user should open something you started (web UI, API, dev server), you cannot forward it yourself: forwards are made from the user's local client, and the server host is usually not routable from their LAN.
- Tell them the exact command to run locally, e.g. `rex -S <host> forward new -L <port>:localhost:<port>` (foreground; add `nohup ... &` to background it), with the host label and port filled in. Bind bare `-L` to loopback; only suggest `-L '*:<port>:...'` if they ask for LAN exposure, and warn if the service is unauthenticated.
- Do not open firewall ports or add ad-hoc tunnels to work around this.
