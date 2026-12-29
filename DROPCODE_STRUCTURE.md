# DropCode project guide

[Setup](README.md#getting-started) | [API reference](README.md#api-reference) | [Security policy](SECURITY.md)

## Browser

`public/index.html` loads `public/js/main.js`, which connects the sharing, receiving and history modules through DOM events. Paths below are relative to `public/js/`.

| Area | Files | Responsibility |
| --- | --- | --- |
| `features/send/` | `editor.js`, `languagePicker.js`, `filePicker.js` | Tabs, synchronized filenames, language selection and file input |
| `features/send/` | `options.js`, `submit.js`, `success.js` | Expiry, passwords, draft protection, uploads, result card and countdown |
| `features/receive/` | `codeInput.js`, `open.js`, `password.js`, `viewer.js` | Code entry, unlock, previews and downloads |
| `features/history/` | `myShares.js`, `recentCodes.js` | Browser storage, deletion and recent code selection |
| `shared/` | `config.js`, `language.js`, `preview.js`, `api.js` | Extension mapping, highlighting, preview cancellation and requests |

The standalone pages `public/how-it-works.html` and `public/api.html` load their own scripts.

## Layout

Tailwind reads `src/styles/input.css`, which imports `legacy.css` and `pages.css`. Edit the source styles and run `npm run build` to regenerate `public/app.css`.

| Left panel | Right panel | Desktop position of My Shares |
| --- | --- | --- |
| Send form | Code entry | Below Receive |
| Share ready | Received content | Below Share ready |
| Send form | Received content | Across both columns |
| Share ready | Code entry | Across both columns |

At 980 px and below, the cards stack vertically. Check all four states with a long filename and a tall image when changing the grid.

## Server and storage

`src/server.js` starts Express and schedules cleanup every minute. `src/app.js` loads storage, mounts routers and serves browser assets. Limits and storage paths live in `src/config.js`.

| Directory | Responsibility |
| --- | --- |
| `src/features/create/` | Validate options, accept uploads, allocate codes and issue creator tokens |
| `src/features/open/` | Challenge locked shares, verify passwords, count views and issue file access tokens |
| `src/features/download/` | Validate access tokens and stream file previews or downloads |
| `src/features/delete/` | Verify creator tokens and remove shares |
| `src/shared/` | Persistence, cleanup, token handling, rate limits and errors |

## Share lifecycle

1. Creation writes metadata to `data.json` and uploaded bytes to `uploads/`. The browser receives the creator token used for deletion.
2. Opening a locked share returns a password challenge. A successful open or unlock consumes one view.
3. At the view limit, text is removed immediately. A file stops accepting new opens. An existing valid token can still request a preview or download until expiry.
4. A completed non-preview download removes a file that has reached its view limit. Cleanup removes expired shares and blocked files with no remaining valid tokens.

## Tests

`tests/share.test.js` starts the app on a temporary port with isolated storage. It checks creation, password challenges, access limits, download and delete behavior, response headers, multipart cleanup and rate limits.
