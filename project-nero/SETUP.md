# Project Nero: setup

Project Nero lives at **lazarai.io/nero**. It has three parts:

| Part | Where it is | What it does |
|---|---|---|
| The network | `public/nero/` | The page visitors see |
| Shared state | `functions/api/nero/` | Visits, repairs, discoveries and secret checks, at `lazarai.io/api/nero/...` |
| World feed | `project-nero/world-feed/` | A separate Worker that reads GDELT every 15 minutes |

All three share one Cloudflare D1 database named `nero`.

Run every command below in VS Code's terminal (**Terminal → New Terminal**), starting from the Lazarai repo folder.

---

## 1. Make a branch

```
git checkout main
git pull
git checkout -b nero
```

Everything you add from here on stays on the `nero` branch. lazarai.io doesn't change until you merge it in step 10.

## 2. Copy the files in

Unzip `project-nero.zip` (double-click it in Downloads), then run this from the repo folder:

```
ditto ~/Downloads/project-nero/add-to-repo .
```

`ditto` adds the new files next to your existing ones. **Don't drag the `public` or `functions` folders in with Finder**: Finder can replace the whole folder, which would delete your current site.

Check with `git status`. You should see `public/nero/`, `functions/api/nero/`, `project-nero/` and `.gitignore` as new, and nothing else changed.

**Don't copy the `keep-private` folder into the repo.** It holds the seals and must never go to GitHub.

## 3. Install Node.js and sign in to Cloudflare (once)

```
node -v
```

If that prints a version number, skip ahead. If it says "command not found", install the LTS version from nodejs.org, then close and reopen the VS Code terminal.

```
npx wrangler login
```

A browser window opens. Approve it with the Cloudflare account that runs lazarai.io.

## 4. Create the database

```
npx wrangler d1 create nero
```

If it asks whether to add the database to a config file, answer **No**.

It prints a `database_id` (a long string with dashes). Open `project-nero/world-feed/wrangler.toml` and replace `PASTE-YOUR-DATABASE-ID-HERE` with it.

Then create the tables and load the seals:

```
npx wrangler d1 execute nero --remote --file=project-nero/schema.sql
npx wrangler d1 execute nero --remote --file=$HOME/Downloads/project-nero/keep-private/seals.sql
```

After that, move the `keep-private` folder out of Downloads to somewhere private. You only need it again if the database is ever rebuilt.

## 5. Connect the database to the site

In the Cloudflare dashboard:

1. Go to **Workers & Pages** and open the lazarai.io Pages project.
2. Go to **Settings → Bindings → Add → D1 database**.
3. Set **Variable name** to `NERO_DB` and pick the `nero` database. Save.
4. Do the same for the **Preview** environment if the settings page has an environment switch, so the branch preview can reach the database too.

## 6. Push the branch

```
git add .
git commit -m "Add Project Nero"
git push -u origin nero
```

Cloudflare builds the branch on its own. Its preview link appears under the project's **Deployments** and usually looks like:

`https://nero.<your-project>.pages.dev/nero/`

## 7. Start the world feed

```
cd project-nero/world-feed
npx wrangler deploy
cd ../..
```

It runs every 15 minutes. Until its first run, the network uses a built-in starting reading. To see whether it has run:

```
npx wrangler d1 execute nero --remote --command "SELECT v FROM meta WHERE k = 'world'"
```

## 8. Test on the preview

- Open the preview link. The network should fade in, and a few seconds later the camera flies to your node, marked "yours".
- Tap **LAZARAI** in the corner to open the test panel. It shows only on branch previews and on your own computer, never on lazarai.io. Its buttons change only what you see, never the shared network, and they open no secrets.
- `…/api/nero/state` should show `visitors` going up as people visit.
- Test in a **private window**, so your testing browser doesn't keep a visitor number.

## 9. Add the doorway to the main page

Open `project-nero/main-page-snippet.html`. It has three pieces to paste into `public/index.html`:

1. The nav link
2. The doorway section
3. The footer lines, including the credit GDELT's terms ask for

Commit and push again, then check the preview.

## 10. Launch

First, clear out the test data so the count starts at zero:

```
npx wrangler d1 execute nero --remote --command "DELETE FROM held; DELETE FROM found; DELETE FROM hits; DELETE FROM tried; UPDATE meta SET v = '0' WHERE k = 'visitors';"
```

Then merge:

```
git checkout main
git merge nero
git push
```

lazarai.io/nero is live a minute or two later.

---

## Later

- **Tuning the world:** The numbers that turn news into tension are under `TUNE` near the top of `project-nero/world-feed/src/index.js`. Watch the readings for a few days, adjust them, then run `npx wrangler deploy` again from that folder.
- **Adding secrets:** New seals go into the `seals` table. After adding any, run `DELETE FROM tried` so earlier misses are checked again. The tool that makes seals needs rebuilding first, so ask Ren.
- **If secret checks start failing under heavy traffic:** Each check does a lot of hashing on purpose. If `/api/nero/open` requests start returning errors, Cloudflare's paid Workers plan raises the time each request is allowed.
- **Re-breaking:** In a region whose tension stays above 0.72, the world feed slowly undoes repairs older than six hours. The settings for this are under `TUNE` as well.

## If something's wrong

- **Counts stay at 0 and nothing grows, or `/api/nero/state` says `not set up`:** The `NERO_DB` binding is missing for that environment (step 5). Add it, then push again so a new build picks it up.
- **The world never changes:** The feed isn't deployed, or its `database_id` is wrong (step 4). Run `npx wrangler tail nero-world-feed` to watch its runs.
- **`/api/nero/...` returns your main page or a 404:** Check whether `functions/_middleware.js` exists, and if it does, make sure it doesn't block `/api/nero/`.
