# Documentation

Project docs are grouped by topic:

```
docs/
├── architecture/     system design, phase decisions, SE overview
├── reference/        databases, roles, permissions (day-to-day lookup)
├── deployment/       production setup guide (LaTeX + PDF)
├── rag/              RAG / smart search pipeline (LaTeX + PDF)
└── reports/          formal reports (internship, etc.)
```

## Quick links

| Folder | Contents |
| --- | --- |
| [`architecture/`](./architecture/) | [Phase 0 decisions](./architecture/PHASE0_DECISIONS.md) · [Phase 1 SE overview](./architecture/PHASE1_SOFTWARE_ENGINEERING.md) · [PDF](./architecture/PHASE1_SOFTWARE_ENGINEERING.pdf) |
| [`reference/`](./reference/) | [Four databases](./reference/DATABASES.md) · [Roles, staff portal & permissions](./reference/ROLES_AND_PERMISSIONS.md) |
| [`deployment/`](./deployment/) | [Deployment guide (PDF)](./deployment/DEPLOYMENT.pdf) · [LaTeX source](./deployment/DEPLOYMENT.tex) |
| [`rag/`](./rag/) | [RAG / smart search guide (PDF)](./rag/RAG.pdf) · [LaTeX source](./rag/RAG.tex) |
| [`reports/internship/`](./reports/internship/) | Internship report (Persian LaTeX / PDF) |

## Compile LaTeX

English product docs share a dark navy cover: [`_shared/pouya-cover.tex`](./_shared/pouya-cover.tex).

```bash
# Deployment guide
cd docs/deployment && xelatex DEPLOYMENT.tex && xelatex DEPLOYMENT.tex

# Phase 1 overview
cd docs/architecture && xelatex PHASE1_SOFTWARE_ENGINEERING.tex && xelatex PHASE1_SOFTWARE_ENGINEERING.tex

# Internship report (university cover — not the product navy cover)
cd docs/reports/internship && xelatex internship_report.tex && xelatex internship_report.tex

# RAG guide
cd docs/rag && xelatex RAG.tex && xelatex RAG.tex
```
