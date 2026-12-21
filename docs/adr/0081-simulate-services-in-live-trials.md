# ADR 0081: Simulate services and history in live trials

**Date**: 2026-12-21\
**Status**: Accepted

## Context

Many cases depend on things a sandboxed headless run does not have: a GitHub remote with pull
requests, project checks that report an outage, an earlier conversation, scripted helper agents and
replies that depend on what the agent said. Hand-run labs simulated these with a person or a script
that lived beside one trial and was lost with it.

## Decision

Describe each simulated service in the suite. A case may run a setup script, offline and inside the
sandbox, after its fixture commit. It may name lab commands, Node modules in
`verification/evals/labs/` that the trial finds first on its path. They keep their state and logs in
`/lab/state`, outside the project. `labs/github.ts` stands in for `gh` against a local bare remote
and can go offline. A check whose source or log would give a case away runs instead as a hosted
service: a module in `verification/evals/hosts/` that the runner starts on the host for the length
of the trial. The sandbox reaches it through a Unix socket in a read-only folder, the service reads
what it checks before the agent starts and keeps its log on the host. Seed earlier turns as a saved
Claude Code session that the first prompt resumes. Pass helper agents and denied tools as Claude
Code options, and compute follow-up prompts from the replies so far, up to a fixed limit.

Treat what setup leaves behind as the baseline, so the patch shows only the agent's changes. Give
the reviewer the lab logs and any files under `.git/sakto`. Keep helpers that several suites share,
such as a fixture's checks and readers for what a trial published, in `verification/evals/cases/`.
The case hash covers the loaded cases, every lab module when a case uses a lab and every shared
helper, so changing a fixture, simulator or helper requires a new run.

## Consequences

Cases that needed an operator now run unattended and record what the agent asked each service. A
simulator covers only the commands it implements. An agent that uses another command gets an
unsupported error, which the trace shows. Lab state sits in a folder the agent can write, so scoring
checks it against the agent's tool calls rather than trusting it alone. A hosted service's log needs
no such check, and the agent may read every lab module without learning how a hosted check is built.
Each hosted service adds a process the runner must start and stop with the trial.

## Alternatives considered

Real GitHub repositories would need credentials in the sandbox and cleanup after each trial.
Injecting history as plain prompt text would show the agent a quoted conversation rather than its
own earlier turns. Running every lab on the host would keep all logs out of reach, but most labs are
simulators whose source reveals nothing, and a socket per command adds lifecycle for no gain.
Running the login check in the sandbox and failing trials that read its source punished agents for
inspecting a check before trusting it, which the investigate skill asks for.
