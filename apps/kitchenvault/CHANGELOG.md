# Changelog

## [1.2.0] - 2027-01-01
### Added
- Runs in Microsoft Edge and Firefox too. Firefox only reads the folder, so new recipes go to your downloads and nothing in the folder is changed.
- Contents list next to a book with many recipes. Click an entry to go to its page.
- PDFs open again at the page where you stopped.
- About window with a link to the full desktop app.

### Changed
- The page of a PDF is sharp on high-resolution screens.
- A library opens without asking about previews. They are made by themselves.
- When you open another library folder, its own backup is loaded. The data of the folder you leave is saved there first.
- Importing a backup checks the file first and keeps a dated copy of your current data.
- Sorting by stars puts files without a rating last.
- The license is CC BY-NC 4.0, the same as Yarny and KitchenKeeper. The license file, the README and the About window show it with the copyright.

### Fixed
- **Send to Kitchen Vault** keeps recipes until the library is open, also when several are sent or the browser has put the tab to sleep.
- Two different recipes with the same name no longer replace each other.
- Bookmarks in saved web recipes remember the place on the page.
- Text with "Saved from:" inside a recipe is no longer removed.
- The timer rings on time when the tab is in the background.
- **Show in Folder** setup finds the library, or asks for it, and turns the setting on once it works.
- An empty browser profile can no longer replace a good backup in the library folder.
- **Resume** continues making previews.

## [1.1.0] - 2026-06-08
### Added
- Per-recipe Shopping List panel with Google Keep and Email export integration
- Email exports automatically include the active recipe name and PDF page number
- Responsive viewer controls toolbar that gracefully collapses button labels on smaller screens

### Changed
- Shopping list is now strictly per-file rather than global
- Added "Clear All" button to the shopping list panel

## [1.0.0] - 2026-06-03
### Initial Release
- Local folder browsing via File System Access API
- PDF and image thumbnail preview generation
- Tagging system with colour-coded chips and autocomplete
- 1–5 star rating system
- Bookmark system with page/scroll position saving
- In-extension PDF and image viewer with zoom controls
- Search across file names, tags, and folder paths
- Filter by file type and rating
- Natural sort (alphabetical with correct number ordering)
- Light and dark theme toggle
- Export/import metadata as JSON
- Reconnect to previously selected folder on relaunch
