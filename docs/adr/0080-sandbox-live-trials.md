# ADR 0080: Run live trials in a bubblewrap sandbox

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A scripted trial cannot answer permission prompts, so the agent runs with every permission. Without
isolation it can read other repositories, use the maintainer's SSH keys and change real files.

## Decision

Launch each trial through bubblewrap, installed by `mise`. Inside, only the disposable project and
trial profile are writable. A case that names its writable paths gets the rest of the project,
including `.git`, read-only, so a forbidden write fails rather than relying on the trace to show it.
The home folder is empty apart from that profile, the environment is cleared, and the Claude Code
and Node binaries are mounted read-only, with the lab sources and the repository's Node packages for
[simulated services](./0081-simulate-services-in-live-trials.md). Bind the Claude Code login file
read-write so a refreshed token reaches the real login. Give the trial its own network through
pasta, also installed by `mise`: it reaches the internet, which the model needs, but pasta forwards
no ports and does not map the gateway address to the host. DNS goes to the host resolver through
pasta. Read the project's state afterwards in a second sandbox with no network, login or Claude
Code, since the agent controls its Git config and hooks.

## Consequences

Repositories, SSH keys and tokens stay out of reach. The agent can still read the login file and
reach the internet, but not services that listen only on the host's loopback interface. Live trials
run only on Linux with unprivileged user namespaces.

## Alternatives considered

Running without a sandbox and relying on a fresh project, cleared tokens and fake services makes an
escape unlikely but not impossible. A container needs a daemon and an image to maintain. Sharing the
host network is simpler but exposes services that trust loopback, such as local databases and
development servers. slirp4netns also isolates the network but is slower and needs a separate
namespace setup step.
