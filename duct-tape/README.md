# 🩹 Duct Tape

> *"Shared code that prevents our projects from falling apart. Probably."*

This folder holds the backend logic, shared utilities, common services, and anything that more than one project needs to stay alive.

Think of it as the nervous system of this monorepo — invisible, critical, and slightly terrifying to refactor.

## What's Inside

```
duct-tape/
├── server/          ← The API server (Express + middleware + manifest loader)
│   └── README.md    ← Full documentation on how to write manifests & handlers
└── db/              ← Database schema, migrations, and archival scripts
    ├── SCHEMA.md    ← Canonical schema reference (17 tables, DynamoDB, S3)
    ├── migrator.js  ← Multi-source migration tool (up/down/status/create)
    └── migrations/
        └── postgres/ ← Baseline (core) migrations (V001–V011+)
```

## What Belongs Here

- The shared API server (one server to rule them all)
- Database migrations and schema management
- Shared utility functions
- Common backend services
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