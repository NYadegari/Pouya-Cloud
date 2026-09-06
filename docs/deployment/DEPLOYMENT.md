# Deployment documentation

The full deployment guide is maintained as a standalone LaTeX document:

- **Source:** [`DEPLOYMENT.tex`](./DEPLOYMENT.tex)
- **Output:** `DEPLOYMENT.pdf` (after compile)

Modern English-only layout (Helvetica Neue, rounded tcolorbox callouts, clean architecture diagram).

## Build PDF

```bash
cd docs/deployment
xelatex DEPLOYMENT.tex
xelatex DEPLOYMENT.tex
```

**Requirements:** TeX Live with `fontspec`, `tcolorbox`, and XeLaTeX.

## Quick reference

| Component | Port | Production command |
|-----------|------|-------------------|
| API | 4000 | `cd backend && NODE_ENV=production npm start` |
| Web | 3000 | `cd frontend && npm run build && npm start` |
| Qdrant | 6333 | `docker compose up -d qdrant` (optional) |

See also: [`README.md`](../../README.md), [`DATABASES.md`](../reference/DATABASES.md), [`docker-compose.yml`](../../docker-compose.yml).
