# Manual deploy and optional Cloudflare setup

Normal deploys are automatic. See [`CLOUDFLARE_AUTOMATION.md`](../CLOUDFLARE_AUTOMATION.md).

Cloudflare Pages hosts the whole site, images included. The site does not use Cloudflare R2.

## Deploy by hand

A manual deploy skips the checks that protect the live site, so run them first. From `the-entity-wiki`:

```bash
npm ci
npm run check:data
node --test scripts/maintenance.test.js
node scripts/build-data.js --check
node scripts/build-sitemap.js --check
npm run verify:offline
npm run test:smoke
npm run cf:pages -- entity-wiki
```

Wrangler asks you to sign in to Cloudflare the first time. The smoke test needs Chrome and the Python `websockets` package.

## Custom domain

1. In the Pages project, open **Custom domains**.
2. Add your domain or subdomain. Cloudflare sets up DNS and SSL if the domain is on Cloudflare.
3. The site address is also written in `SEO_SITE_BASE` (`web/games/dbd/config.js`), `web/index.html`, `web/robots.txt` and `web/sitemap.xml`. Update those too.

## Optional: serve images from R2

This is not in use. The code supports it if you ever want images outside Pages.

1. Create an R2 bucket and make it public.
2. Upload the images. This needs `rclone`. Re-running it sends only changed or missing files.

   ```bash
   ./scripts/upload-r2-assets.sh \
     --bucket <bucket> \
     --public-base-url https://<your-assets-domain> \
     --source web/dbd_images
   ```

3. Set `window.DBD_IMAGE_BASE_URL = "https://<your-assets-domain>"` in `web/index.html`, before the runtime scripts. Without it, the site uses its own `dbd_images` folder.
