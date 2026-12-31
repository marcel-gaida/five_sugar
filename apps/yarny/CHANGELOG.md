# Changelog

## [1.17.0] - 2026-12-30

### Added

- Yarny saves the date when you mark a pattern as finished. The Project tab shows it below the status, and so does the **Finished** label on a cover when you point at it.
- Sort by **Recently finished**. The pattern you finished last comes first. Patterns you marked as finished before this version have no date and come after those with one.

### Changed

- "Continue working" shows how many pages a pattern has, such as "Page 3 of 8".
- New screenshots in the README show this version.

## [1.16.0] - 2026-12-30

### Added

- **Mark finished** below an open pattern, beside **Add bookmark**, for files and links. It sets the status Finished. Click it again to go back to the status before.
- A check mark on the cards in "Continue working" does the same without opening the pattern. The card leaves the row, and **Undo** is shown for a short time.

### Removed

- The percentage for saved web pages, in "Continue working" and in all bookmark lists. It only said how far down the page you were, with ads and comments included, and not how much of the pattern was done. The card now shows the website and your row. Bookmarks still go to the same place, also older ones.

## [1.15.2] - 2026-12-30

### Changed

- The number in "Save row/round bookmark" and the big counter are now the same number. Type 56 and the counter shows 56. Count to 33 and the field shows 33. Opening a saved row, Undo, Reset and switching counters change both.
- After saving, the number stays where it is. Before, the field jumped to the next number while the counter did not.
- Two saved rows with the same number but different notes are both kept. Saving the same row with the same note again updates its place.

### Fixed

- Saved rows no longer say "Round 55" and "Row 0" at the same time. Older ones that did now show and restore the row in their name.
- Bookmarks in long live streams save the real time. Before, every one was saved as 277:46:40. Times over a day are shown the way YouTube shows them, such as 133:09:38:56.
- Saving a row takes the current time of the video, also while "Add bookmark" is open.

## [1.15.1] - 2026-12-30

### Fixed

- Bookmarks you add yourself and rows saved from the counter are now listed together, in the order of the pattern. Before, your own bookmarks were always added at the end. In a link with several web pages, the bookmarks of each page stay together.
- Adding a bookmark updates every list at once, including "Continue working".
- Saved rows show the right counter names right after you add, delete or undo a counter. Before, the old names stayed until the Counter tab was opened again.

### Development

- A new test checks that no source file has damaged special characters.

## [1.15.0] - 2026-12-30

### Added

- **Line marker** on saved web pages. Drag it or use the arrow keys, and it moves from one line of text to the next. Every page has its own marker.
- **Add note** on saved web pages. Click a word to pin a note, or drag over words to highlight them. Pictures can be marked too. The notes are listed in the Project tab and found by the search.
- Marks stay on their words when the page changes elsewhere. If the words themselves are gone, Yarny says so, does not show the mark, and keeps the note in the Project tab.
- Marks are saved in Yarny only. The page still opens live, and the website never gets the text of your notes.

### Changed

- Covers show the whole page in its real shape. Before, the edges were cut off. The space for covers is a little taller, so upright pages stay large.
- Files without a preview show a page with a small ball of yarn, in the color of your theme.

- "Continue working" shows a new cover as soon as it is made, not only after the next refresh.
- Saved links go to your last spot, and bookmarks react, as soon as a page can be read. Before, Yarny waited until all ads had loaded.

### Known limits

- **Next round** and **Fill from pattern** do not work on web pages yet. Videos have no notes or line marker, only bookmarks.

## [1.14.4] - 2026-12-30

### Changed

- YouTube links without a cover show an old TV wrapped in yarn. Other links keep the world wrapped in yarn.

## [1.14.3] - 2026-12-29

### Changed

- Links without a cover show a world wrapped in yarn, in the color of your theme. It replaces the plain globe and play symbols.

## [1.14.2] - 2026-12-29

### Changed

- **Set thumbnail** works in links as in PDFs: drag a frame over the part of the page or video you want as the cover. You can scroll the page while you choose. **Choose a picture**, next to **Open in browser**, still uses a picture from your computer.

## [1.14.1] - 2026-12-29

### Changed

- **Add link** saves links in the folder "Online Patterns" in your main folder, apart from your other patterns. Yarny makes the folder when you save the first link. You can still choose another folder in the window.

## [1.14.0] - 2026-12-29

### Added

- **Add link** saves a link to a YouTube video or a web page in your library. You can also copy a link and press Ctrl+V. Yarny looks up the name and tells you if you already have the link.
- Links open live in Yarny from their own website, so the creator gets the visit. Only the link is saved. **Open in browser** is always there.
- Bookmarks for links: a time in a YouTube video, or a spot on a page. Links also open again where you left off.
- Tags, stars, folders, search, counters, project details, **Want to make**, **Surprise me** and "Continue working" work with links. The file type menu has **Links**.
- **Set thumbnail** in an open link lets you choose a picture for it.
- **Settings > Links** can clear the cookies and temporary files of websites.
- Web pages run closed off from your files and from Yarny's data. They can't use the camera, microphone or location, and new windows and downloads go to your browser, only after a click.
- The README has screenshots and a short overview of all versions. Pattern names, covers and pages in the pictures are blurred.

## [1.13.4] - 2026-12-29

### Changed

- The rating stars are easier to see in all four themes. Filled stars are stronger in Cream Teal and Solarized, and the outlines of empty stars are stronger everywhere.

### Fixed

- A pattern that was replaced by another file with the same name, or changed in another program, gets a new preview the next time Yarny starts or scans the folder. Covers chosen with **Set thumbnail** stay.
- To find previews that are already out of date, this version makes all previews once more. You can keep using Yarny meanwhile.

## [1.13.3] - 2026-12-29

### Changed

- **Delete Folder** asks first and says how many patterns are in the folder. Before, the folder went to the Recycle Bin right away.
- If your pattern folder can't be reached, Yarny says so and offers **Try Again** instead of showing an empty library.

### Fixed

- Making previews releases its memory after every file.
- A damaged file no longer starts "Making previews" again every time the list changes. It is tried again at the next scan.
- Stopping the previews lasts until you choose Resume or the folder is scanned again. Quick clicks on Stop and Resume no longer start the work several times.
- Selecting a range with Shift works after the list was filtered or sorted.
- File, folder and tag names with characters such as `&` and `<` are shown correctly and get their preview.
- Closing a pattern right after opening it from a bookmark no longer causes an error.
- The welcome page no longer covers the library when Yarny starts slowly.
- Pressing Enter twice while renaming a file renames it only once.
- If Yarny's data can't be saved for a moment, it tries again after 3 seconds. Data restored from a backup is saved right away.
- Renaming a tag also renames it in the suggestions you dismissed.
- The search says "1 result" instead of "1 results".

### Removed

- Unused code for opening files through a `yarny://` address. Links in patterns open only web and email addresses.

## [1.13.2] - 2026-12-29

### Changed

- All buttons around an open pattern have the same height, text size and outline. **Next round** and the tools next to it are equally wide, and so are the three buttons at the top.
- Buttons keep their size when they are switched on. Only the color changes.
- The page and zoom buttons use line icons like the other buttons. The bar below the pattern needs fewer rows in small windows.
- "+ Add Bookmark" is now "Add bookmark", written like the other buttons.

## [1.13.1] - 2026-12-29

### Added

- A small tag next to the name of an open pattern shows the kind of file: PDF, WORD, EPUB or IMAGE.

### Changed

- The name, stars, buttons and tags above an open pattern are now one section with the same background. The stars and buttons share one row when there is room, which leaves more space for the pattern.
- **Add tag** is a small field next to your tags instead of a dashed bar across the whole width.
- The README describes these changes.

### Fixed

- When file extensions are turned off in Settings, they are also hidden in the name of the open pattern and in the Bookmarks list.

## [1.13.0] - 2026-12-28

### Added

- **Start window**: while Yarny gets ready, a small window shows the name, version, creator and license, with a progress bar and what is happening (unpacking, starting, opening your library).
- A clear message if Yarny can't be unpacked, for example because the drive is full, or can't be started.

### Changed

- The main window opens when your library is ready, so you no longer see it empty first.
- The README describes the start window.

### Fixed

- Opening Yarny a second time while it is open no longer unpacks it again over the files in use. It brings the open window to the front.

## [1.12.0] - 2026-12-28

### Added

- **Word documents (.docx) and e-books (.epub)** open like any other pattern, with Next round, line marker, notes, bookmarks, counters, project details, tags and covers. Yarny makes a PDF copy the first time and never changes the original.
- The chapters of an e-book fill the **Contents** tab, and the main search finds the patterns in your e-books, even before you open them.
- The file type menu has **Word** and **E-books**.
- Yarny shows how far it is while it gets a file ready, and says why when a file can't be opened, such as a copy-protected e-book or a Word document with a password.

### Changed

- Word documents and e-books are no longer listed under "files are not shown". Older Word files (.doc) and Kindle files still are.
- The README describes these changes and the licenses of the new libraries.

## [1.11.0] - 2026-12-28

### Added

- **Next round** button: moves the line marker to the next written round, sets the counter and shows the reminder for it. It works with text PDFs and with picture-only patterns. It can miss a round, and then you can go on from a marker you place by hand.
- **Notes on the page:** pin a note to a spot or highlight a line with **Add note**. The Project tab lists the notes and the search finds them. PDF files are not changed.
- **Reconnect:** when patterns were renamed or moved outside Yarny, it offers to connect their tags, notes, counters and other details again. It asks first and saves a backup.
- Sort by **Newest first** and **Recently opened**.
- **Clear filters** turns off all filters at once. When nothing is found, **Clear search and filters** starts over.
- Yarny says how many files in your folder it can't show, and lists them.

### Changed

- Long pattern names use up to two lines in the grid.
- Bookmarks no longer show "row: 0".
- The filter line above the patterns also shows the file type.
- Main buttons in the Solarized theme are easier to read.
- The README describes these changes.

## [1.10.1] - 2026-12-28

### Changed

- In the Black & White theme, covers now always show their real colors. Only the interface is black and white.
- The theme has new fonts: Montserrat for headings and navigation, and Inter for small text. Both are free, come with Yarny and work offline. They replace Schibsted Grotesk.

## [1.10.0] - 2026-12-28
### Added
- New theme **Black & White**: a white page, black text, thin lines and no moving background, made to distract as little as possible.
- In this theme, covers and tag colors are gray until you point at them. Open patterns keep their real colors.
- The theme has its own font, Schibsted Grotesk. It is free, comes with Yarny and works offline.

### Changed
- The README describes the new theme and the font's license.

## [1.9.0] - 2026-12-28
### Added
- The Tag Manager shows how many patterns have each tag.

### Changed
- **Rename**, **Show in folder** and **Set thumbnail** are named buttons at the top of an open pattern. Before, they were small icons.
- Settings uses switches for thumbnail previews, file extensions and the compact grid, so you can see what is on.
- **Clear all data** has its own section at the end of Settings and says what it removes.
- The Tag Manager lists tags from A to Z. Its buttons are always visible and work with the keyboard.
- The list view has fixed columns for name, stars, status and tags.
- Settings, Tag Manager and About have a solid background, so the text is easier to read.
- The README describes these changes.

### Fixed
- The ✕ that closes the Tag Manager and About is now visible in dark themes.
- Closing a pattern while you select a thumbnail also ends the selection. Before, it stayed on in the next pattern.

## [1.8.2] - 2026-12-28
### Changed
- The search bar is larger, has a search icon and starts where the patterns start. It grows with the window, up to a comfortable width.
- In small windows the search bar keeps enough room to show its hint text.
- The README mentions that the search bar grows with the window.

### Fixed
- The ✕ that clears the search now appears while there is text in the search bar.

## [1.8.1] - 2026-12-28
### Added
- Deleting a bookmark can be undone, wherever you delete it. If you delete several, you can undo them one by one.
- Scrolling at the bottom of a page goes to the next page, and scrolling up at the top goes to the previous one.

### Changed
- "Continue working" shows only patterns with marked progress: a row count, a line marker, a bookmark or the status Active. Before, turning a page was enough. It opens the pattern at the marked page.
- "Continue working" shows the last 3 projects. Before, it showed up to 8.
- The README describes scrolling through pages, undo for bookmarks and what "Continue working" shows.

### Fixed
- Scrolling over an open pattern seemed to do nothing on large screens, because almost the whole page was already visible.
- Bookmark names with characters such as < are shown the way you typed them.

## [1.8.0] - 2026-12-28
### Added
- **All patterns** at the top of the sidebar shows the patterns from every folder. Yarny starts with it.
- Each folder in the sidebar shows how many patterns are in it.
- Deleting a tag can be undone while the Tag Manager is open, also when you deleted several.

### Changed
- Scrolling over an open pattern moves the page and no longer counts rows. You can turn counting on again in the Counter tab under "Name and repeat". Scrolling over the big number still counts.
- The progress of new previews is a slim bar at the bottom of the window. It no longer covers buttons.
- Text, stars and tags are easier to read in all three themes. Empty stars are outlines, and light tags have dark text.
- Dialogs and tag menus have a solid background.
- "Continue working" is shown in All patterns.
- The README describes All patterns, folder counts, deleting tags and the new scroll setting.

### Fixed
- The button for file extensions in Settings says what it will do. Before, its text did not follow the setting.
- After you choose another library folder, Yarny shows that folder instead of an empty list.
- Previews are not made before you answer the question about them on the first start.
- Only a left click deletes a tag in the Tag Manager.

## [1.7.1] - 2026-12-28
### Added
- Right-click a bookmark in the sidebar and choose **Delete Bookmark** to remove it without opening the pattern.

### Changed
- The README describes how to delete bookmarks from the sidebar.

## [1.7.0] - 2026-12-28
### Added
- Contents tab for books and magazines: a list of the patterns in the file, grouped by chapter, next to the open page. Click a pattern to go to its page. The pattern you are looking at stays highlighted.
- The list is made from the contents stored in the PDF. If there are none, Yarny uses the printed contents page or the large pattern titles in the book.
- "Find in this book" searches the list.
- "Add this page" adds your own entry to the list, in any PDF.
- "Look for patterns" makes a list for shorter files that hold several patterns.
- The main search also finds patterns inside books. They are shown under "In your books" with the book and page, and open on the right page.

### Changed
- Books open with their contents next to them, unless you are counting rows in them. Close the tab once and it stays closed until you open it again.
- The first time version 1.7.0 starts, it reads PDF files over 10 MB in the background to make the lists.
- The README describes how to use the Contents tab.

### Fixed
- Closing a pattern and quickly opening it again no longer shows that its materials could not be read.

## [1.6.2] - 2026-12-28
### Added
- The rating filter has "Rated (any stars)", which shows only patterns you have rated.

### Changed
- Sorting by "Rating (Low → High)" starts with 1 star and goes up to 5. Patterns without stars come last. Before, they came first.
- Patterns with the same rating are sorted by name.

## [1.6.1] - 2026-12-28
### Added
- The rating filter has every option: 1, 2, 3, 4 and 5 stars, and Not rated. "Or more" options are there for 2, 3 and 4 stars.

### Changed
- The rating filter looks through all folders, like the tag and status filters, and is shown in the line above the patterns. Clicking a folder turns it off.

### Fixed
- When you change a rating while a rating filter is on, the list updates right away.

## [1.6.0] - 2026-12-28
### Added
- Filter by tag: a Tags tab in the sidebar with the number of patterns for each tag, and a tag menu next to the other filters. Choose several tags to narrow it down, or choose Untagged to find patterns without tags.
- Merge tags: combine two tags into one in the Tag Manager. Yarny saves a backup first, and Undo separates them again while the Tag Manager is open.
- "Want to make": a new project status, with its own list at the top of the sidebar. It can be set for many selected patterns at once.
- "Surprise me": picks a random pattern from what you are looking at.
- A line above the patterns shows which tag and status filters are on.

### Changed
- Renaming a tag to a name you already use offers to merge the two tags. Before, it was refused.
- Clicking a folder turns off the tag and status filters, so the folder is always shown.
- The README describes how to find patterns and merge tags.

### Fixed
- The tags of an open pattern are updated when a tag is renamed.
- Tag names with quotation marks are shown correctly in the Tag Manager.
- The thumbnail progress box no longer lets the patterns behind it show through.

## [1.5.1] - 2026-12-28
### Fixed
- Assign Tags lists every tag you have. Before, it only listed tags that a selected pattern already had, and clicking one did nothing.
- Cancel in the Assign Tags window takes back the changes made there. Before, it kept them.

### Changed
- One click adds a tag to all selected patterns, and a second click removes it from all of them. Each tag shows whether all, some or none of them have it.
- The README describes how to tag many patterns at once.

## [1.5.0] - 2026-12-27
### Added
- Up to three ranked tag suggestions for patterns with unclear names, with the words behind each one. The top one is marked as most likely.

### Changed
- When Yarny reads a pattern's text, common words count little or nothing and rare words count more. This replaces a fixed list of blocked words, so words like "cat" and "bear" now count.
- Suggestions from file names work as before.
- The README explains how filler words are ignored.

### Fixed
- `npm test` works with current Node.js versions.

## [1.4.0] - 2026-12-27
### Added
- Settings > Automatic backups: choose the folder where automatic backups are saved. Existing backups are moved there.
- If the chosen backup folder can't be reached, Yarny saves backups in the default folder and moves them over later.
- Tag suggestions such as Plants, Pets, Animals, Sea Creatures, Birds, Food or Halloween, based on the file name or the content of the pattern. They work offline and nothing is tagged without your click.
- "Suggest tags for my library" in the Tag Manager, and "Suggest tags" for selected patterns, with a list to review first, a backup and Undo.

### Changed
- "Open automatic backups" moved from Data to the new Automatic backups section in Settings and is now called "Open backup folder".
- The README describes tag suggestions and the Automatic backups section.

## [1.3.0] - 2026-12-27
### Added
- Settings > Finished photos: choose the folder where finished photos are saved. Photos Yarny already saved are moved there.
- Buttons to open the photo folder from Settings and to go back to the default folder.
- A note on the Project tab when a photo can't be found, for example when its drive is not connected.

### Changed
- Yarny's saved photos don't show up as patterns when the photo folder is inside the pattern library.
- If the photo folder can't be used, the message says so instead of blaming the photo.
- The README describes the Finished photos section in Settings.

## [1.2.0] - 2026-12-27
### Added
- Hook size, yarn and materials are read from the pattern and filled in on the Project tab. Text you typed yourself is never replaced.
- Picture-only patterns are read with the text recognition built into Windows. It is free and works offline.
- Materials field on the Project tab, and a "Fill from pattern" button to read the list again.
- The Project tab shows where the finished photo is saved, with a button to open the folder.
- Search also covers materials.

### Changed
- New finished photos are named after their pattern.
- Updated Electron from version 34 to 45.
- Updated the build tool (electron-builder) from version 25 to 26 and removed an old version pin that blocked it. Installing and building now need Node.js 22.12 or later.
- The license, CC BY-NC 4.0, is now stated in the README, the About panel, the package details and a new LICENSE file.
- Marcel Gaida is named as the author in the README, the About panel and the package details.

### Fixed
- The line marker belongs to the page where it was added. It no longer appears on every page.
- PDF files can no longer run code through a known weakness in the PDF viewer (CVE-2024-4367).

## [1.1.1] - 2026-12-27
### Fixed
- An open PDF or image now resizes by itself when the window gets bigger or smaller. Clicking the zoom button is no longer needed.
- The page also resizes when switching to or from full-width view.
- The zoom level and place on the page stay the same after resizing.
- The About panel shows the correct version.

### Changed
- Rewrote README.md for the Windows desktop app. It previously described the older Chrome extension.

## [1.1.0] - 2026-12-27
### Added
- Patterns reopen at the last page, zoom and scroll position.
- Line marker that can be dragged and resized, with its own position on every page.
- Several named counters per pattern, with repeats, reminders and undo (Ctrl+Z).
- Project details: status, hook size, yarn, notes and a finished photo.
- "Continue working" row and a status filter on the home screen.
- Daily automatic backups (last 30 kept), plus a backup before import, clear and combining older data.
- Setting to stop scrolling over a pattern from counting rows.

### Changed
- All copies of Yarny now share one data file in `%APPDATA%\yarny\library`.
- Full export includes counters, project details and photos.
- Search also covers hook size, yarn and notes.

### Fixed
- Renaming a pattern works and never replaces another file.
- Moving a pattern never overwrites a file with the same name.
- Tags, ratings, bookmarks and counters follow a renamed or moved pattern.
- Zoom and bookmarks work on images.
- Plain bookmarks no longer reset the row counter.

## [1.0.1] - 2026-06-06
### Added
- Documented the Row Counter feature in the README.md.
- Created `YarnVault_Release.zip` containing only the files needed to run the extension for easier installation.

### Changed
- Updated README.md installation steps to link to the new release zip file.
- Updated README.md to accurately document the available app themes (Light Mode, Dark Mode, Solarized Dark).
- Added a technical structure breakdown to the README.md.
- Changed the project license to Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0).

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
