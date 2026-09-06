# Deployment

Production and local deployment guide.

| File | Description |
| --- | --- |
| [`DEPLOYMENT.tex`](./DEPLOYMENT.tex) | LaTeX source (English) |
| [`DEPLOYMENT.pdf`](./DEPLOYMENT.pdf) | Compiled guide |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Compile instructions |

```bash
cd docs/deployment
xelatex DEPLOYMENT.tex
xelatex DEPLOYMENT.tex
```

Requires TeX Live with `fontspec`, `tcolorbox`, and XeLaTeX.

See also: [`../reference/DATABASES.md`](../reference/DATABASES.md), [`../../docker-compose.yml`](../../docker-compose.yml).
