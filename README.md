# GrindLog

A desktop app for Windows that tracks what you study. It works offline and keeps your data on your computer.

![A track with two of five topics done](docs/screenshot.png)

## What it does

- Sort topics into tracks and categories, with tags, numbers and links to resources.
- See how much is done, search, and show only pending or finished topics.
- Share a track as JSON without your progress, or add one that someone shared with you.
- Export and restore a backup that includes your progress.
- Check GitHub for a newer version.

## Install

Download the setup file from the [latest release](https://github.com/Arekes101/grindlog/releases/latest). Installing a newer version keeps your data.

## Your data

Everything is in `%APPDATA%\grindlog\tracker-data.json`. If that file is ever damaged, GrindLog restores its own copy of the last save and keeps the damaged file next to it. Only the update check uses the internet.

## Develop

You need Node.js 22 or later.

```bash
npm install
npm start         # run the app
npm test          # test saving, importing and sharing
npm run smoke     # start the app, check that the page loads, and close it
npm run dist      # build the installer and the portable app in dist/
```

| Path | Purpose |
| --- | --- |
| `src/main/main.js` | The window, updates and messages from the page |
| `src/main/store.js` | Reads and writes the data files |
| `src/renderer/app.js` | The page |
| `src/renderer/tracks.js` | Cleans, imports and shares track data |

**Built with:** Electron, plain JavaScript

## License

[MIT](LICENSE)
