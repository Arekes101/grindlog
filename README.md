# GrindLog

An offline desktop progress tracker for study tracks, categories, topics, and resource links — with progress-free JSON sharing.

## Features
- **Tracks, Categories & Topics**: Create custom tracks, organize topics into categories, track completion percentage, and filter by search or status (`All` / `Pending` / `Done`).
- **Resource Links & Tags**: Attach clickable resource links (`Title | https://...`), `#` numbers, and tags (`Easy`, `Medium`, `Hard`, `Core`, `Advanced`) to any topic.
- **Share Tracks Without Progress**: Copy or download any track as a `.json` file containing only its structure, topics, tags, and resource links (personal completion state is excluded).
- **Add Shared Tracks**: Import shared `.json` files or paste copied track JSON directly without overwriting existing tracks.
- **Full Backups & In-Place Updates**: Export/import full backups including progress, and check for updates via **Updates** (`Arekes101/grindlog`). Installing a newer setup `.exe` preserves all local data in `%APPDATA%\grindlog\tracker-data.json`.

## Development
```bash
npm install
npm start
```

## Packaging Windows Installer
```bash
npm run dist
```
Outputs `GrindLog-Setup-<version>.exe` and `GrindLog-Portable-<version>.exe` in `dist/`.

## License

[MIT](LICENSE)
