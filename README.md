# Muse

Muse is an open-source, local-first knowledge workspace for Windows. It combines a flexible Tiptap editor, page templates, Gemini writing tools, encrypted Google OAuth, GitHub database backup, and a customizable macOS-style Liquid Glass interface.

## Development

```bash
npm install
npm run electron:dev
```

Build the Windows installer and portable executable with `npm run electron:build`. Artifacts are written to `release/`.

## Connections

- **Gemini:** add your own API key in Settings → Muse AI.
- **Google Drive:** create an OAuth client of type Desktop app and paste its Client ID in Settings → Google Drive.
- **GitHub database:** use a fine-grained token with repository Contents read/write permission. Tokens are encrypted with Electron `safeStorage`, never localStorage.
- **OTA source:** set any public `owner/repository` with GitHub Releases in Settings → Updates, including a repository for your own fork.

The GitHub database is readable JSON with schema identifier `muse.workspace.v1`. Pull validates this structure before replacing the current workspace.

## Privacy

Notes save locally first. Cloud synchronization only runs after the user configures the relevant provider. API keys and account tokens are not committed to the repository.

## License

Apache-2.0. See [LICENSE](LICENSE).
