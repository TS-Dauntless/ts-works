# 🩹 Duct Tape

> *"Shared code that prevents our projects from falling apart. Probably."*

This folder holds the backend logic, shared utilities, common services, and anything that more than one project needs to stay alive.

Think of it as the nervous system of this monorepo — invisible, critical, and slightly terrifying to refactor.

## What Belongs Here

- Shared utility functions
- Common backend services
- Database connectors & shared schemas
- Anything two or more projects would otherwise copy-paste (we have standards... low ones, but still)

## Philosophy

```
if (usedInMultipleProjects) {
  moveHere();
} else {
  keepItWhereItIs(); // don't over-engineer, friend
}
```

## Rules of Duct Tape

1. **Don't break the tape** — changes here ripple everywhere
2. **Document your exports** — future-you will thank present-you
3. **No project-specific logic** — if it only serves one ship, it belongs on that ship

---

*Part of the [ts-works](../README.md) monorepo — held together by caffeine and this folder.*