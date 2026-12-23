# Decision: one config file for project facts

**Date:** 2026-12-23
**Status:** Active

## Decision

Everything that differs between projects (lanes, gate commands, channels, how to start the app) is in
`loop.config.json`. Skills and scripts name no project.

## Why

The workflow came from one project, where lane names, paths and channel ids were spread over scripts and
prompts. Moving it meant editing all of them, and improvements could not travel back.

## Alternatives considered

- **A template with search-and-replace.** Every update has to be repeated by hand in each project.
- **An installable package or plugin.** Better for many projects, but agents then can't read and
  improve the rules in the repo they work in, which the retro depends on.

## What would change our mind

Three or more projects using this and drifting apart. Then the scripts should become a plugin, with the
config and docs left in each repo.
