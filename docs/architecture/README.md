# Architecture

High-level design for Pouya Cloud — kept aligned with the **running** codebase.

| File | Description |
| --- | --- |
| [`PHASE0_DECISIONS.md`](./PHASE0_DECISIONS.md) | Locked buyer auth, cookies, OTP rules |
| [`PHASE1_SOFTWARE_ENGINEERING.md`](./PHASE1_SOFTWARE_ENGINEERING.md) | Phase 1 overview **as implemented** (four DBs, staff portal, RAG, orders) |
| [`PHASE1_SOFTWARE_ENGINEERING.tex`](./PHASE1_SOFTWARE_ENGINEERING.tex) / [`.pdf`](./PHASE1_SOFTWARE_ENGINEERING.pdf) | Same overview as PDF (diagrams) |
| [`PHASE1_SOFTWARE_ENGINEERING.full.md`](./PHASE1_SOFTWARE_ENGINEERING.full.md) / [`.pdf`](./PHASE1_SOFTWARE_ENGINEERING.full.pdf) | Long original draft (archive — not current) |

Day-to-day lookup (DBs, roles): [`../reference/`](../reference/).

```bash
cd docs/architecture
xelatex PHASE1_SOFTWARE_ENGINEERING.tex
xelatex PHASE1_SOFTWARE_ENGINEERING.tex
```
