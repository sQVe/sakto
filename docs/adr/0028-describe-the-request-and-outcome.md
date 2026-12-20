# ADR 0028: Describe the request and stopping point

**Date**: 2026-12-17\
**Status**: Accepted

## Context

An agent choosing between skills may see only their names and descriptions.

## Decision

Write a short "Use when..." sentence in the user's words. State the outcome that distinguishes the
skill from its closest alternative. Keep steps in the skill body.

## Consequences

For `full-stop`, write "Use when the user asks for full stop, or to get a PR they name ready for
them to merge by fixing its checks and review feedback. Never merges." A question like "What does
full stop mean?" asks for an explanation.

## Alternatives considered

Lists of trigger words cannot distinguish a request from a question about it.
