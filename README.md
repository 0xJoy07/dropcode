# DropCode

Share text, code or a file using a four-character code, a link or a QR code. DropCode runs on a single Node.js server with local disk storage. No account or external database is required.

## Getting started

Install [Node.js](https://nodejs.org/) 20 or newer and run these commands from the repository root.

```sh
npm ci
npm start
```

Open [DropCode](http://localhost:3000/), the [walkthrough](http://localhost:3000/how-it-works.html) or the [interactive API reference](http://localhost:3000/api.html). The API reference sends **real requests** that can consume views or delete shares.

Set `PORT` to change the default port of 3000. On first start, DropCode creates `data.json` and `uploads/`.

## Sharing and receiving

1. Choose **Text**, **Code** or **Files & images**. In Code mode, rename a file in either name field. Typing `server.js` selects JavaScript. Choosing another language updates the extension. Choose **Auto** to detect the language from the content.
2. Set an expiry, view limit and optional password. Choose **Create share** to replace the form with the code, QR code and direct link. **Share another** returns to the editor.
3. Enter or paste the code in **Receive**. The fourth character opens the share automatically. A wrong password does not consume a view.
4. Use **My Shares** to copy codes or delete shares from the browser that created them. **Recent codes** lists the last five opens on this device.

Text and Code use the same editor. Drafts stay in memory, and the browser may warn before you leave with unsent content. Sharing a file preserves an unsent editor draft.

Preview supported images, PDFs, audio, video and text before sharing or after opening. Text file previews display the first 200 KB. Replacing or dismissing a preview cancels its pending download.

## Limits

| Setting | Supported values |
| --- | --- |
| Text or code | Up to 200,000 characters |
| Upload | One file up to 50 MB |
| Blocked extensions | `exe`, `bat`, `cmd`, `sh`, `msi`, `dll`, `com`, `scr` |
| Expiry | 10 minutes, 1 hour (default), 1 day or 7 days |
| Views | Unlimited (default), 1 or 5. Burn after read forces 1 |
| Optional password | At least 4 characters |
| Rate limit | 30 requests per minute per IP for each group of create, open/unlock, download and delete routes |

## API reference

All share routes start with `/api/share/`. Errors return JSON with an `error` field. Use `GET /api/health` for health checks. Opening a real share can consume a view.

| Method | Route | Behavior |
| --- | --- | --- |
| POST | `text` | JSON with required `text` and optional `language`, `filename` and share options |
| POST | `file` | Multipart form with one `file` and optional share options |
| GET | `:code` | Returns content or a password challenge |
| POST | `:code/unlock` | Accepts JSON with `password` and returns the opened share |
| GET | `:code/download?token=TOKEN` | Downloads a file. Append `&preview=1` to preview without triggering final download cleanup |
| DELETE | `:code` | Requires the creator token in the `x-creator-token` header |

Both creation routes accept `expiryMinutes`, `maxViews`, `burnAfterRead` and `password`. Successful creation returns HTTP 201 with `code`, `expiresAt` and `creatorToken`. Keep the creator token private.

```sh
curl http://localhost:3000/api/share/text \
  -H "Content-Type: application/json" \
  -d '{"text":"print(42)","filename":"example.py","language":"python","expiryMinutes":60,"maxViews":5}'
```

For API clients, `language` defaults to `plaintext`. The browser handles inference from filenames. A successful file open returns an `accessToken` valid for up to ten minutes, bounded by share expiry.

## Development

| Command | Purpose |
| --- | --- |
| `npm start` | Build CSS and start Express |
| `npm run build` | Regenerate `public/app.css` |
| `npm run dev:css` | Watch styles in one terminal |
| `npm run dev:server` | Restart the server on changes in another terminal |
| `npm test` | Run API tests using temporary storage |

See [project structure](DROPCODE_STRUCTURE.md) for the module map and lifecycle. Run the build and tests before submitting a pull request.

## Deployment

### Vercel demo

With `VERCEL=1`, DropCode writes to the instance's temporary directory. Check `/api/limits` for the active storage mode. Shares can disappear on restart or be unavailable on another instance. Use this mode only for demonstrations with disposable data. Uploads are limited to 50 MB, and the hosting platform's request-body limit still applies.

### Persistent hosting

Run one process per writable, persistent data directory. Back up metadata and uploads together. Anyone with a code can open an unprotected share. Review the [security policy](SECURITY.md) before public deployment and the [licensing notice](LICENSE.md) before redistribution.
