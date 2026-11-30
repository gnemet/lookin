# `<Feature>` — Requirements (EARS)

> The **what**. Behavioral invariants, one constrained testable clause each, in
> EARS form. Business **why** → `brief.md` (tag each req with its goal `G#`).
> Enforcement → `design.md`. Proof (written first) → `tests.md`. Open work → `tasks.md`.
>
> Patterns: **U** Ubiquitous (always) · **E** Event (When …) · **S** State
> (While …) · **X** Unwanted (If … then …) · **O** Optional (Where … enabled).
> Status: draft — one of draft / active / done (YYYY-MM-DD) / superseded → [[spec]] / abandoned (YYYY-MM-DD, reason).
> Status legend: `[x]` verified · `[~]` partial · `[ ]` planned.
>
> Table form (new specs, since 2026-10-19): one table per pattern heading, one row per requirement,
> columns `ID | Pattern | Status | Goal | Clause`. `ID` matches `^[UESXO][0-9]+$` and starts with `Pattern`;
> `Status` is `[x]`, `[~]` or `[ ]`; `Goal` is a `G#` from `brief.md`. Existing specs keep bullets.
> Schema: `docs/schemas/specs/requirements.schema.yaml` (registered in `scripts/registry/doc_types.yaml`);
> `CHECK-doc_schema` validates it. A pipe inside a clause is written `\|`.
>
> Service levels: a clause that serves a product SLA cites its id (`SLO-<nn>`) and never restates the
> number — the SLA is its one home (`docs/rules/03_testing_verification/service_levels.md`).
>
> Placeholders are written in backticks (`` `<system>` ``) — a bare `<system>` is parsed as an
> HTML tag and silently dropped by every Markdown renderer.
>
> EARS shapes (copy one):
> - Ubiquitous:  *The `<system>` **shall** `<response>`.*
> - Event:       ***When** `<trigger>`, the `<system>` **shall** `<response>`.*
> - State:       ***While** `<state>`, the `<system>` **shall** `<response>`.*
> - Optional:    ***Where** `<feature included>`, the `<system>` **shall** `<response>`.*
> - Unwanted:    ***If** `<condition>`, **then** the `<system>` **shall** `<response>`.*

## U — Ubiquitous

| ID | Pattern | Status | Goal | Clause |
|---|---|---|---|---|
| U1 | U | `[ ]` | G? | The `<system>` **shall** `<response>`. |

## E — Event-driven

| ID | Pattern | Status | Goal | Clause |
|---|---|---|---|---|
| E1 | E | `[ ]` | G? | **When** `<trigger>`, the `<system>` **shall** `<response>`. |

## S — State-driven

| ID | Pattern | Status | Goal | Clause |
|---|---|---|---|---|
| S1 | S | `[ ]` | G? | **While** `<state>`, the `<system>` **shall** `<response>`. |

## X — Unwanted behavior

| ID | Pattern | Status | Goal | Clause |
|---|---|---|---|---|
| X1 | X | `[ ]` | G? | **If** `<condition>`, **then** the `<system>` **shall** `<response>`. |

## O — Optional / conditional

| ID | Pattern | Status | Goal | Clause |
|---|---|---|---|---|
| O1 | O | `[ ]` | G? | **Where** `<feature enabled>`, the `<system>` **shall** `<response>`. |
