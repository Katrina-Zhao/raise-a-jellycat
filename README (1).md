# Raise a Jellycat

Independent source export of the published English site. The full app includes the 66-plush catalog, gift activation, printable gift cards, two-person care, and shared notes.

## Open it locally

- Double-click **Open Preview.html** to browse and search the gallery immediately.
- For the full app on an Apple silicon Mac, double-click **Start Website.command**. The local-use archive includes an official Node.js runtime for that platform. For the GitHub source archive, or on Intel Mac, Windows, or Linux, install Node.js 24 or later, then double-click the applicable launcher or run `node server.mjs --open` in this folder.
- If the browser does not open automatically, visit <http://127.0.0.1:8787>. Keep the terminal open while using the app. No npm installation, server account, or ChatGPT session is needed for local use.
- To try both sides, create a room in one browser window, copy the invite, and open it in a private window. Both windows connect to the same local database. Data stays in `data/rooms.sqlite`. Use the same browser again to reopen your room.

## Put the source on GitHub

Create a repository, then commit and push the **contents** of this folder using Git. This preserves hidden files such as `.github/workflows/pages.yml` and applies `.gitignore`. The source archive contains a clean application, with no existing accounts, room data, credentials, or ChatGPT hosting configuration.

### Publish the full app with a shareable URL

Keep the source on GitHub and connect the repository to Cloudflare Workers. Cloudflare hosts the JavaScript server and D1 database, so people on different devices can join the same room.

1. In the project folder, run `npm install`, then `npx wrangler login` and `npx wrangler d1 create raise-a-jellycat`.
2. Paste the returned D1 database ID into `wrangler.jsonc` in place of `REPLACE_WITH_YOUR_D1_DATABASE_ID`. Commit that configuration. The database ID is a resource identifier. Authentication tokens stay outside the repository.
3. Run `npm run deploy`. Wrangler applies the database migrations and prints the public URL.
4. To deploy future pushes automatically, connect your GitHub repository to that Worker using [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/). Set `npm run deploy` as the deployment command.

### Publish a github.io gallery

In the GitHub repository, go to **Settings → Pages** and select **GitHub Actions** as the source. Then open **Actions → Publish gallery to GitHub Pages → Run workflow**. The workflow prints the `github.io` URL for the searchable gallery. GitHub Pages serves static files, so gift activation, care rooms, and shared notes run on the full-app deployment described above. See [GitHub Pages documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).

## Project layout

- `src/` contains the HTML, CSS, browser JavaScript, catalog, API worker, and builder.
- `migrations/` contains the SQL schema for both local SQLite and hosted D1.
- `server.mjs` runs the full app locally.
- `wrangler.jsonc` configures Cloudflare deployment.
- `.github/workflows/pages.yml` publishes the static gallery.

The original code is distributed under the included MIT license. Jellycat names, trademarks, and product photographs are third-party material and are outside that license. Photo copies in the download are excluded by the repository's default Git ignore rules. Hosted builds can use the catalog's original photo URLs.

The Node.js runtime in the local-use archive is separately licensed. Its license is in `runtime/darwin-arm64/LICENSE`. It is excluded from Git by default.
