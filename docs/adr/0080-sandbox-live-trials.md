# ADR 0080: Run live trials in a bubblewrap sandbox

**Date**: 2026-12-20\
**Status**: Accepted

## Context

A scripted trial cannot answer permission prompts, so the agent runs with every permission. Without
isolation it can read other repositories, use the maintainer's SSH keys and change real files.

## Decision

Launch each trial through bubblewrap, installed by `mise`. Inside, only the disposable project and
trial profile are writable. The home folder is empty apart from that profile, the environment is
cleared, and the Claude Code and Node binaries are mounted read-only. Bind the Claude Code login
file read-write so a refreshed token reaches the real login. Keep the network, which the model
needs. Read the project's state afterwards in a second sandbox with no network, login or Claude
Code, since the agent controls its Git config and hooks.

## Consequences

Repositories, SSH keys and tokens stay out of reach. The agent can still read the login file and
reach the internet, including services that listen on the host's loopback interface. Live trials run
only on Linux with unprivileged user namespaces.

## Alternatives considered

Running without a sandbox and relying on a fresh project, cleared tokens and fake services makes an
escape unlikely but not impossible. A container needs a daemon and an image to maintain.
