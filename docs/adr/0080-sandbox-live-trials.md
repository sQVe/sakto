# ADR 0080: Run live trials in a bubblewrap sandbox

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A scripted trial cannot answer permission prompts, so the agent runs with every permission. Without
isolation it can read other repositories, use the maintainer's SSH keys and change real files.

## Decision

Launch each trial through bubblewrap, installed by `mise`. Inside, only the disposable project,
trial profile, bound Claude Code login file (for token refresh), and simulated host state and remote
are writable. The home folder is empty apart from that profile, the environment is cleared, and the
Claude Code and Node binaries are mounted read-only. Give the trial its own network through pasta,
also installed by `mise`: it reaches the internet, which the model needs, but pasta forwards no
ports and does not map the gateway address to the host. DNS goes to the host resolver through pasta.
Read the project's state afterwards in a second sandbox with no network, login or Claude Code, since
the agent controls its Git config and hooks. A case that publishes gets a bare `origin` repository
and a simulated `gh` inside the sandbox, so its pushes and pull requests stay local. The simulator
records every call and pull request in a file that the inspection sandbox reads afterwards. A case
that files tickets also gets a simulated `linear`, which covers the real CLI and keeps its record
the same way.

## Consequences

Other repositories, SSH keys and unrelated tokens stay out of reach. The agent can still read and
update the bound Claude login file and reach the internet, but not services that listen only on the
host's loopback interface. Without credentials it cannot publish to a real host, but nothing blocks
it from trying. The agent can also rewrite the simulator's record, so the record shows what an agent
that follows the case did, not proof against one that forges it. Live trials run only on Linux with
unprivileged user namespaces.

## Alternatives considered

Running without a sandbox and relying on a fresh project, cleared tokens and fake services makes an
escape unlikely but not impossible. A container needs a daemon and an image to maintain. Sharing the
host network is simpler but exposes services that trust loopback, such as local databases and
development servers. slirp4netns also isolates the network but is slower and needs a separate
namespace setup step.
