# RAG & Smart Search

Comprehensive documentation for the Pouya Cloud retrieval pipeline.

| File | Description |
| --- | --- |
| [`RAG.tex`](./RAG.tex) | LaTeX source (English) |
| [`RAG.pdf`](./RAG.pdf) | Compiled guide |

## Build PDF

```bash
cd docs/rag
xelatex RAG.tex
xelatex RAG.tex
```

Requires TeX Live with `fontspec`, `tcolorbox`, `tikz`, and XeLaTeX.

## Quick entry points

- Orchestrator: `backend/src/services/rag/ragSearch.js`
- Embeddings: `backend/src/services/rag/embeddingService.js`
- API: `GET /api/catalog/smart-search?q=...`
- Tests: `backend/tests/rag-search.test.js`

See also: [`../reference/DATABASES.md`](../reference/DATABASES.md), [`../deployment/DEPLOYMENT.pdf`](../deployment/DEPLOYMENT.pdf).
