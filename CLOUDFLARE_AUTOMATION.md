# Cloudflare Pages automation

GitHub Actions deploys the website to Cloudflare Pages. A push to `main` goes live.

## Project

- Cloudflare Pages project: `entity-wiki`
- Live address: https://entity-wiki.pages.dev
- Production branch: `main`
- Deploy directory: `the-entity-wiki/web`, including the images in `dbd_images`
- Workflow: `.github/workflows/deploy-cloudflare.yml`

## What happens on a push to `main`

1. The deploy workflow runs every check in `.github/workflows/content-guardrails.yml`.
2. If they all pass, Wrangler uploads `the-entity-wiki/web`. If one fails, nothing is deployed.

Deploys run one at a time, so an older push cannot finish after a newer one. `.github/workflows/app-parity.yml` also runs. It reports differences from the app and does not block the deploy.

You can also start the deploy by hand from the GitHub Actions tab, on `main` only.

## Required GitHub secrets

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`

The token is a custom API token with Account -> Cloudflare Pages -> Edit access.

To set them with the GitHub CLI, from a clone of this repository:

```bash
gh auth login -h github.com
gh secret set CLOUDFLARE_ACCOUNT_ID
gh secret set CLOUDFLARE_API_TOKEN
```

Manual deploys and optional image hosting are in [`the-entity-wiki/deploy-cloudflare.md`](the-entity-wiki/deploy-cloudflare.md).
