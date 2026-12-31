# Yarny

A crochet pattern organizer and viewer for Windows. Yarny works with the pattern files already on your computer, with no account and no subscription.

**Current version: 1.17.0** (see [all updates](#all-updates) or the detailed [changelog](CHANGELOG.md))

![Yarny library with folders on the left, the Continue working row at the top and pattern cards with stars and tags](docs/screenshots/library.png)

The screenshots show a sample library. Pattern names, covers and pages are blurred on purpose.

## Features

### Organize your library
- Browse a folder of patterns and its subfolders. Yarny reads PDF files, Word documents (DOCX), e-books (EPUB) and pictures (JPG, PNG, WebP and GIF). See [Word documents and e-books](#word-documents-and-e-books).
- Save links to YouTube videos and blog pages next to your patterns. See [Links to videos and web pages](#links-to-videos-and-web-pages).
- Add colored tags and 1 to 5 star ratings.
- Get tag suggestions such as Plants, Pets, Animals or Sea Creatures. Yarny only suggests, and you choose what gets added. See [Tag suggestions](#tag-suggestions).
- Search by file name, folder, tag, hook size, yarn, materials or notes, including notes on the pages. The search bar grows with the window. The search also finds patterns inside your books.
- Filter by tag, file type, rating or project status. See [Find a pattern](#find-a-pattern).
- Keep a **Want to make** list, and let **Surprise me** pick a pattern for you.
- Switch between a grid and a list. The list has fixed columns for name, stars, status and tags.
- Rename patterns or move them between folders. **Rename**, **Show in folder** and **Set thumbnail** are at the top of an open pattern. Yarny never replaces another file with the same name, and your tags, bookmarks, counters, notes and project details follow the pattern.
- If you rename or move files in Windows instead, Yarny notices and offers to reconnect their details. See [Files renamed or moved outside Yarny](#files-renamed-or-moved-outside-yarny).
- Sort by name, rating, **Newest first**, **Recently opened** or **Recently finished**.

### Follow a pattern
- **Next round** moves the line marker to the next written round and counts it. See [Next round](#next-round).
- Put notes and highlights on a page. See [Notes on the page](#notes-on-the-page).
- Books and magazines show a clickable list of their patterns. See [Patterns inside books](#patterns-inside-books).
- Patterns reopen at the page, zoom level and spot where you left off.
- The page resizes with the window and in full-width view, and keeps your zoom level and place.
- A line marker shows your current row. Drag it to move it, or drag its bottom edge to resize it. The marker belongs to the page where you add it, so other pages stay clear until you add one there.
- Bookmarks save places you want to return to. If the counter is above 0, a bookmark also saves the row, and opening it sets the counter back to that row (**Undo** in the Counter tab reverses this). A bookmark made at row 0 only goes to the place. The **Bookmarks** tab in the sidebar lists them all. Click one to open it, or right-click it and choose **Delete Bookmark** to remove it without opening the pattern. After you delete a bookmark, **Undo** is shown at the bottom left for 15 seconds, or longer while you point at it.

### Word documents and e-books
Word documents (.docx) and e-books (.epub) open like any other pattern. Next round, the line marker, notes, bookmarks, counters, project details, tags and covers all work in them. The file type menu above the patterns has **Word** and **E-books**.

- **How it works:** Yarny makes a PDF copy of the file and shows you that. Your original file is never changed, and nothing leaves your computer.
- **The first opening takes a moment.** Most files are quick. A large book with many photos can take 15 seconds or more, and Yarny shows how far it is. After that, the copy is used.
- **Contents:** the chapters of an e-book fill the **Contents** tab. Yarny reads your e-books in the background after it starts, so the main search finds their patterns too.
- **Copies:** they are kept in `%APPDATA%\yarny\copies` and can be about as large as the e-book. You can delete them at any time, and Yarny makes them again when needed. Copies you have not used for 90 days are removed.

What to know:

- A Word document can look a little different than in Word, and its pages can end in other places. Printed page numbers are left out for that reason.
- E-books have no fixed pages, so the page numbers in Yarny differ from those in a printed book or another reader.
- If you edit the original file, Yarny shows the new version. Markers and notes stay at their old spot on the page, so they may no longer fit the text.
- Copy-protected e-books and Word documents with a password can't be opened. Older Word files (.doc) and Kindle files are not supported.

### Links to videos and web pages
![Add a link window with the fields Web address, Name and Folder](docs/screenshots/add-link.png)

Click **Add link** above the patterns, or copy a link and press Ctrl+V in the library. Yarny looks up the name of the video or page, and you can change it. If you already have the link, Yarny tells you.

![A web page open in Yarny with the bar Back, Reload and Open in browser, and two bookmarks below it](docs/screenshots/link-page.png)

- **Links have their own folder.** They go to "Online Patterns" in your main folder (the **Library Location**), apart from your other patterns. Yarny makes this folder when you save the first link, and it shows in the folder list. You can choose another folder in the window.
- **Only the link is saved.** The page opens live from its own website, with its ads and everything else on it, so the creator gets the visit. Yarny does not save, change or block anything on the page. You need to be online to open it.
- **Open in browser** opens the same page in your normal browser. A video continues there from the same time.
- **Bookmarks** save a time in a YouTube video, such as 12:35, or a spot on a page. Yarny takes the time when you click **Add bookmark**, so you can type the name while the video goes on. Click the bookmark to jump there. This also works for another page you went to from the link. In a live stream that never ends, YouTube only lets you go back a limited time (about 12 hours in our test), so older bookmarks there can no longer be reached.
- **Pick up where you left off:** a link opens again at the same time or spot.
- **Notes and the line marker** work on web pages, but not on videos. Click **Line marker** to mark your row, then drag it or use the arrow keys. It moves from one line of text to the next. Click **Add note** and click a word to pin a note, or drag over words to highlight them. Pictures can be marked too.
- **Everything else works as usual:** tags, stars, folders, search, counters, project details, **Want to make**, **Surprise me** and "Continue working". The file type menu has **Links**.
- **Covers:** a link starts with a small picture and the name of the website: a world wrapped in yarn for web pages, an old TV wrapped in yarn for YouTube videos. Click **Set thumbnail** in an open link and drag a frame over the part of the page or video you want as the cover, as in a PDF. You can scroll the page while you choose. **Choose a picture** uses a picture from your computer instead.

What to know:

- Notes, highlights and the line marker are saved in Yarny only. The website never gets the text of your notes.
- Yarny remembers a mark by the words around it, so it stays in place when the page gets longer or shorter. If the creator changes those words, Yarny tells you and does not show the mark in a wrong spot. The note stays in the **Project** tab.
- **Next round** and **Fill from pattern** do not work on web pages yet.
- Google does not allow signing in inside other apps. To like, comment or use a Premium account, choose **Open in browser**.
- Links and downloads that need a new window open in your browser. Pages can't see your files or your Yarny data.
- If a website changes its page, Yarny looks for the text at your bookmark. If that text is gone, it goes to about the same height on the page.
- A link is a small .url file in your pattern folder, the standard link file of Windows. It also opens with a double-click in File Explorer, and .url files you already have in the folder show up in Yarny.

### Next round
![Open pattern with a line marker, a highlight, a pinned note, the Next round button and the Counter tab](docs/screenshots/pattern-counter.png)

Open a pattern and click **Next round** below the page. Yarny puts the line marker on the first written round, sets the counter to its number and shows any reminder for it. Each click goes one round further, also onto the next page. The arrow beside the button goes back one round.

- **Several rounds in one line:** for "Rnds 6-10", each click counts one round and the marker stays on the line until round 10 is done.
- **A new part:** when a part starts again at round 1, the counter does too.
- **Start somewhere else:** put the line marker on a round and click **Next round** to go on from there.
- **Undo** in the Counter tab also moves the marker back.

It works with text PDFs, Word documents, e-books and picture-only patterns. Yarny reads pictures with the text recognition built into Windows, which takes a few seconds the first time. Nothing leaves your computer.

Yarny looks for words such as Rnd, Round, Row or R with a number at the start of a line. It can miss a round, above all in pictures, unusual layouts and charts, so keep an eye on the pattern. In a check of 104 patterns, rounds were found in 102, and in 71 of these no round number seemed to be missing. If a round is missing, place the marker by hand and go on from there.

### Notes on the page
Click **Add note** below the page, then click a spot to pin a note there, or drag across a line to highlight it. Type your note, such as "used 5 mm here", and click **Done**. A highlight can also stay without text.

Click a pin or highlight to change or delete it. **Undo** is shown for a short time after you delete one. The Project tab lists all notes of the pattern, and a click on one opens its page. The main search finds them too. Notes are saved in Yarny only, so your pattern files are never changed. Notes also work on saved [web pages](#links-to-videos-and-web-pages).

### Count rows
- Use several named counters per pattern, such as "Leg 1" and "Leg 2".
- Set a repeat to see your place in it, such as "Repeat 2, row 3 of 8".
- Add reminders for one row, or for every few rows.
- Save a row with a part or note under **Save row/round bookmark**. Its number is always the same as the counter: type 56 and the counter shows 56, count to 33 and the field shows 33.
- Undo counter changes, including a reset or a deleted counter.

### Track projects
![Project tab of a finished pattern with status, finished date, hook size, yarn, materials and notes](docs/screenshots/project.png)

- Set a status: Want to make, Active, Paused, Finished or Frogged.
- When you are done, click **Mark finished** below the pattern, or the check mark on its card in "Continue working". Click **Finished** again to take it back. Yarny saves the date and shows it in the Project tab. To see all finished patterns, choose **Finished** in the status menu above the patterns.
- Hook size, yarn and materials are filled in from the pattern the first time you open its Project tab. This works with text PDFs, Word documents, e-books and picture-only patterns.
- **Fill from pattern** reads the list again. It only fills empty fields, so your own text stays. In books, it reads the page you have open and the next one.
- Add notes and a finished photo. The Project tab shows where the photo is saved and can open its folder.
- Choose your own photo folder in **Settings > Finished photos**. Yarny moves the photos it already saved there.
- Pick up your projects from the "Continue working" row at the top of **All patterns**. It shows the last 3 patterns in which you counted rows, placed a line marker, saved a bookmark or chose the status Active. Each card shows where you are, such as "Page 3 of 8". Only opening a pattern does not put it there. Finished, paused and frogged projects are left out.

### Find a pattern
![List view filtered by the tag Beginner, with the Tags tab in the sidebar and the active filter above the patterns](docs/screenshots/tag-filter-list.png)

- **All patterns:** Yarny starts here and shows the patterns from every folder. Click it at the top of the sidebar to come back to it. Folders you have hidden with a right-click are left out. **Delete Folder** in the same menu asks first, then moves the folder and everything in it to the Recycle Bin.
- **Folder can't be reached:** if the drive with your patterns is not connected, Yarny says so and shows **Try Again**. Your tags, notes and progress stay saved.
- **By folder:** click a folder to see only the patterns stored directly in it. The number next to a folder says how many there are. Point at the folder to see how many more are in its subfolders.
- **By tag:** open the **Tags** tab in the sidebar. It shows every tag with its number of patterns. Click a tag to see its patterns from all folders. Click more tags to see only patterns that have all of them, such as Animals and Halloween. **Untagged** shows patterns without tags. The tag menu above the patterns does the same for one tag.
- **By rating:** the rating menu above the patterns finds patterns with exactly 1, 2, 3, 4 or 5 stars, patterns that are not rated, or patterns with at least 2, 3 or 4 stars. **Rated (any stars)** shows everything you have rated. It looks through all folders. When you sort by rating, patterns without stars always come last.
- **Want to make:** click it at the top of the sidebar to see your list. To add a pattern, open it and choose **Want to make** in its Project tab. To add several, select them with Ctrl+click and click **Want to make** above the patterns. Patterns that are already Active, Paused, Finished or Frogged keep their status.
- **Surprise me:** picks a random pattern from the folder or filter you are looking at, including subfolders. It leaves out finished and frogged projects unless you filter by one of those. You can open the pattern, put it on your Want to make list, or ask for another one.

![Surprise me window with a random pattern and the buttons Close, Another one and Open](docs/screenshots/surprise-me.png)

Filters work together, so you can search within a tag. The line above the patterns shows which filters are on. Click a filter there to turn it off, or click **Clear filters** to turn them all off. Clicking a folder or **All patterns** does the same. If nothing is found, **Clear search and filters** starts over.

### Patterns inside books
![Contents tab with the patterns of a book grouped by chapter, next to the open page](docs/screenshots/book-contents.png)

Open a book or magazine and the **Contents** tab shows its patterns next to the page, grouped by chapter.

- **Go to a pattern:** click its name. The pattern you are looking at stays highlighted while you turn pages.
- **Find in this book:** type part of a name to shorten the list. Press Enter to open the first match.
- **Add this page:** go to a page, click **+ Add this page** and type a name. Use it for a pattern that is missing from the list, or for a part you often return to. Click × to remove your entry.
- **From All patterns, or any folder:** type a word such as "octopus" in the main search. **In your books** shows matching patterns with their book and page, and opens the book there.

![Search for bear with matching patterns under In your books](docs/screenshots/book-search.png)

The tab opens by itself for files with more than 40 pages, unless you are counting rows in them. If you close it, it stays closed until you click **Contents** below the page. For shorter files with several patterns, open the tab and click **Look for patterns**.

Yarny makes each list once, on your computer. It uses the contents stored in the PDF or e-book, or else the printed contents page or the large titles in the book. E-books and PDFs over 10 MB are read in the background after Yarny starts, so the main search knows them. Other books are added when you first open them. A book made only of scanned pictures gets no list, but you can add its pages yourself. Your files are never changed.

### Files renamed or moved outside Yarny
If you rename or move patterns in File Explorer, or move your whole library, Yarny shows a line at the top when it starts: "2 patterns were renamed or moved outside Yarny." Click **Review** to see what it found, uncheck anything that is wrong, and click **Reconnect**. Tags, stars, bookmarks, counters, notes and project details then belong to the files at their new place.

- After you move your whole library, choose its new place with **Change Folder** first.
- Yarny recognizes a moved file by its name, and a renamed file by its size and date. It learns the size and date while the file is in your library, so files renamed before version 1.11.0 can't be recognized.
- If more than one file could be the right one, Yarny does not guess. The details stay saved.
- Nothing changes until you click **Reconnect**, and Yarny saves a backup first. **Not now** hides the line until you start Yarny again.

### Files that are not shown
Yarny can't open some files, such as older Word documents (.doc) and Kindle e-books. If your folder has any, **files are not shown** appears under Library Location. Click it to see which ones. To use them in Yarny, save them as PDF or DOCX.

### Merge or delete tags
![Tag Manager with suggested tags, Merge tags and the list of tags with their number of patterns](docs/screenshots/tag-manager.png)

Open the Tag Manager and click **Merge tags** to combine two tags, such as "Plants" and "Plant". Choose the tag to remove and the tag to keep. Every pattern with the first tag gets the second one instead. You can also use the merge button next to a tag, or rename a tag to a name you already use. Yarny saves a backup first, and **Undo** separates the tags again while the Tag Manager is open.

The Tag Manager lists your tags from A to Z. The number next to a tag says how many patterns have it.

Click the bin next to a tag to delete it. This also takes it off every pattern that has it. **Undo** brings the tag back to the same patterns while the Tag Manager is open. If you deleted several tags, click **Undo** once for each. Renaming a tag or closing and opening the Tag Manager again ends the chance to undo.

### Tag many patterns at once
![Assign Tags window for three selected patterns](docs/screenshots/assign-tags.png)

Select the patterns and click **Assign Tags**. The window lists every tag you have. Click a tag to add it to all selected patterns, and click it again to remove it from all of them. A check mark means all of them have the tag, and "3 of 12" means only some do. To make a new tag, type its name. **Done** keeps your changes and **Cancel** takes them back.

### Tag suggestions
- **One pattern:** open it and look for "Suggested" next to its tags. Click a tag to add it, or click × to stop suggesting it for that pattern.
- **Your whole library:** open the Tag Manager and click **Suggest tags for my library**. The suggestions are grouped by tag. Uncheck what doesn't fit, then click **Add tags**.
- **Selected patterns:** select them, click **Assign Tags**, then **Suggest tags**.

Yarny looks at the file name first. For names that say nothing, such as "Pattern 12", it can read the pattern itself, including picture-only files. In the library window, this starts with the **Read patterns with unclear names** button and can take a few minutes. Tags found this way are less certain, so they start unchecked.

When Yarny reads a pattern, it ignores filler such as "hook", "yarn" and "2 mm". Words that many patterns mention, such as "hat" or "egg", count little or nothing, and rare words such as "otter" count a lot. You get up to three guesses with the words behind them, and the top one is marked as most likely. How common each word is was measured once on 655 real patterns and is built into Yarny. Some patterns never say what they show, so they get no suggestion.

If you already have a similar tag, such as "Plant" or "Ocean", Yarny uses yours. It saves a backup before adding tags to many patterns, and **Undo** takes them back while the window is open. Suggestions come from a word list built into Yarny. They are free, work offline, and can be wrong.

### Themes
| Cream Teal | Graphite Amber |
| --- | --- |
| ![Library in the light Cream Teal theme](docs/screenshots/library.png) | ![Library in the dark Graphite Amber theme](docs/screenshots/theme-dark.png) |
| **Solarized** | **Black & White** |
| ![Library in the dark Solarized theme](docs/screenshots/theme-solarized.png) | ![Library in the Black & White theme, with covers in color](docs/screenshots/theme-mono.png) |

Cream Teal (light), Graphite Amber (dark), Solarized (dark) and Black & White (light).

Black & White is made to distract as little as possible: a white page, black text, thin lines and no moving background. Only the interface is black and white. Covers, photos and open patterns always keep their real colors. Tag colors are gray until you point at them. Headings and navigation use the font Montserrat, everything else uses Inter, which is easier to read at small sizes. Your tag colors stay saved and come back when you choose another theme.

Choose a theme at the top right or in **Settings > Display**.

## Getting started
1. Open `dist-1.1.0\Yarny_Portable.exe`. Nothing needs to be installed. The folder keeps the name `dist-1.1.0` so existing shortcuts still work, but it contains version 1.17.0. A start window shows how far it is until your library appears.
2. Choose the folder where you keep your patterns.
3. Click a pattern to open it.
4. Use the **Next round**, **Line marker**, **Add note**, **Contents**, **Counter** and **Project** buttons below the pattern.

### Start window
![Design of the start window with the Yarny logo, creator and license](docs/screenshots/start-window.png)

Yarny is a single file that unpacks itself each time you open it. This usually takes about 10 seconds, and longer when the PC is busy or a virus scanner checks the file. The start window shows the name, version, creator and license, and what is happening. The picture shows its design. The version and the progress are added while it runs:

- **Unpacking Yarny**, with a percentage
- **Starting Yarny**
- **Opening your library**

It closes by itself when your library is on screen. Windows may check the file before Yarny can show anything, most likely the first time you open a new version. If Yarny is already open, opening it again brings that window to the front.

## All updates
A short overview of every version, newest first. The [changelog](CHANGELOG.md) has the details.

| Version | Date | What is new |
| --- | --- | --- |
| 1.17.0 | Dec 30, 2026 | The date a pattern was finished, sorting by recently finished, and "Page 3 of 8" in "Continue working". |
| 1.16.0 | Dec 30, 2026 | Mark a pattern as finished with one click. Web pages no longer show a percentage. |
| 1.15.2 | Dec 30, 2026 | The counter and the number for saving a row are always the same. Bookmarks in live streams save the real time. |
| 1.15.1 | Dec 30, 2026 | Bookmarks and saved rows are listed together in page order. Saved rows always show the current counter names. |
| 1.15.0 | Dec 30, 2026 | Notes, highlights and the line marker on saved web pages. Covers show the whole page. New picture for files without a preview. |
| 1.14.4 | Dec 30, 2026 | YouTube links without a cover show an old TV wrapped in yarn. |
| 1.14.3 | Dec 29, 2026 | New picture for links without a cover: a world wrapped in yarn. |
| 1.14.2 | Dec 29, 2026 | **Set thumbnail** in a link: drag a frame over the page or video, as in a PDF. |
| 1.14.1 | Dec 29, 2026 | Links are saved in their own folder, "Online Patterns". |
| 1.14.0 | Dec 29, 2026 | **Add link** for YouTube videos and blog pages, with bookmarks for times and spots. |
| 1.13.4 | Dec 29, 2026 | New previews for files that were replaced or changed. Clearer rating stars in every theme. |
| 1.13.3 | Dec 29, 2026 | Bug fixes. **Delete Folder** asks first, and **Try Again** appears when the pattern folder can't be reached. |
| 1.13.2 | Dec 29, 2026 | Even button sizes and wording around an open pattern. |
| 1.13.1 | Dec 29, 2026 | File type tag (PDF, WORD, EPUB or IMAGE) and one tidy section above an open pattern. |
| 1.13.0 | Dec 28, 2026 | Start window with progress. |
| 1.12.0 | Dec 28, 2026 | Word documents (.docx) and e-books (.epub). |
| 1.11.0 | Dec 28, 2026 | **Next round**, notes on the page, reconnecting moved files, sorting by newest or recently opened, **Clear filters**. |
| 1.10.1 | Dec 28, 2026 | Covers keep their real colors in Black & White. New fonts: Montserrat and Inter. |
| 1.10.0 | Dec 28, 2026 | Black & White theme. |
| 1.9.0 | Dec 28, 2026 | Named buttons, switches in Settings, pattern counts in the Tag Manager, fixed columns in the list. |
| 1.8.2 | Dec 28, 2026 | Larger search bar that grows with the window. |
| 1.8.1 | Dec 28, 2026 | Undo for deleted bookmarks, scrolling from page to page, and a shorter "Continue working" row with marked progress only. |
| 1.8.0 | Dec 28, 2026 | **All patterns**, pattern counts for folders, undo for deleted tags, text that is easier to read. |
| 1.7.1 | Dec 28, 2026 | Delete bookmarks from the sidebar. |
| 1.7.0 | Dec 28, 2026 | **Contents** tab for books and magazines, and a search that finds patterns inside books. |
| 1.6.2 | Dec 28, 2026 | **Rated (any stars)** filter. Patterns without stars are always sorted last. |
| 1.6.1 | Dec 28, 2026 | Every star rating as a filter, across all folders. |
| 1.6.0 | Dec 28, 2026 | Tag filter, merging tags, **Want to make** and **Surprise me**. |
| 1.5.1 | Dec 28, 2026 | **Assign Tags** lists every tag, and **Cancel** takes changes back. |
| 1.5.0 | Dec 27, 2026 | Up to three ranked tag suggestions for patterns with unclear names. |
| 1.4.0 | Dec 27, 2026 | Your own backup folder and tag suggestions. |
| 1.3.0 | Dec 27, 2026 | Your own folder for finished photos. |
| 1.2.0 | Dec 27, 2026 | Hook size, yarn and materials filled in from the pattern, also from pictures. Line marker for each page. |
| 1.1.1 | Dec 27, 2026 | Open patterns resize with the window. |
| 1.1.0 | Dec 27, 2026 | Reopening where you left off, line marker, several counters, project details, "Continue working" and daily backups. |
| 1.0.1 | Jun 6, 2026 | Documentation, a release zip and the CC BY-NC 4.0 license. |
| 1.0.0 | Jun 3, 2026 | First release, as a Chrome extension: folders, previews, tags, stars, bookmarks, viewer and search. |

## Keyboard and mouse

| Action | Control |
| --- | --- |
| Previous or next PDF page | Left or right arrow, or keep scrolling at the top or bottom of the page |
| Add or remove a row (Counter tab open) | Up or down arrow, or scroll over the big number |
| Undo a counter change (Counter tab open) | Ctrl+Z |
| Add a link you copied (library open) | Ctrl+V |

Scrolling over the pattern moves the page. At the bottom of a page, scroll on to go to the next one. At the top, scroll up to go to the previous one. If you want it to count rows instead, open **Name and repeat** in the Counter tab and turn on "Scrolling over the pattern counts rows".

## Your data and backups
Your pattern files stay in your own folder. Everything you add in Yarny is saved on this computer in `%APPDATA%\yarny\library`:

| Item | Contents |
| --- | --- |
| `yarny_data.json` | Tags, ratings, bookmarks, counters, project details, notes on pages, contents of books and settings |
| `photos` | Copies of finished project photos, named after the pattern, unless you chose another folder in Settings. Your original photos stay where they are |
| `backups` | Automatic backups, unless you chose another folder in Settings |
| `locations.json` | The backup folder you chose. It is kept separately so Yarny can find your backups even if the data file is damaged |

PDF copies of Word documents and e-books are in `%APPDATA%\yarny\copies`. They are not part of your backups, because Yarny can make them again.

Websites you open in Yarny can keep cookies and temporary files, as in any browser. They are stored in `%APPDATA%\yarny\Partitions`, apart from your browser and your Yarny data. **Settings > Links > Clear website data** removes them. Your saved links stay.

- Yarny makes one backup on each day you change something, and keeps the last 30.
- It also makes a backup before importing or clearing data and before merging tags, adding suggested tags to many patterns or reconnecting moved files. It keeps the last 10 of these.
- Automatic backups do not include your pattern files or finished photos.
- **Settings > Export full backup** saves your Yarny data and finished photos in one file. **Import backup** restores it.

### Settings > Display
![Settings panel with the sections Display, Scanning and Finished photos](docs/screenshots/settings.png)

Choose the theme here. Three switches turn thumbnail previews, file extensions and the compact grid on or off. The file extension setting applies to the library, the open pattern and the Bookmarks list. Next to the name of an open pattern, a small tag always shows the kind of file: PDF, WORD, EPUB, IMAGE, LINK or YOUTUBE. Point at the name to see the full file name or the address of a link.

If you replace a pattern with another file of the same name, or change it in another program, Yarny makes a new preview the next time it starts or scans the folder. The old one is shown until then. A cover you chose with **Set thumbnail** stays.

### Settings > Clear all data
This section is at the very end of the Settings panel. It removes the tags, ratings, bookmarks, counters, custom thumbnails, notes and project details from all patterns. Your pattern files and settings stay. Yarny asks first and saves a backup.

### Settings > Automatic backups
This section sits between **Finished photos** and **Links** in the Settings panel. It shows the full path of the backup folder, with these buttons:

- **Choose another folder** opens the Windows folder picker. Yarny copies your existing backups to the new folder, checks the copies, and then removes the old ones. Other files in that folder are not touched.
- **Open backup folder** shows the folder in File Explorer.
- **Use the default folder** appears only after you choose your own folder. It moves the backups back.

If your backup folder can't be reached, for example because a drive is unplugged, Yarny uses the default folder and moves those backups over the next time it starts with your folder available. A folder on another drive or in a synced folder such as OneDrive also protects your backups if this PC's drive fails. If you use Yarny on more than one PC, choose a separate backup folder for each.

### Settings > Finished photos
This section sits between **Scanning** and **Automatic backups** in the Settings panel. From top to bottom, it shows:

- The full path of the folder where Yarny saves finished photos.
- **Choose another folder**, which opens the Windows folder picker.
- **Open photo folder**, which shows the folder in File Explorer.
- **Use the default folder**, which appears only after you choose your own folder.
- A short message with the result, such as "Photo folder saved. 1 photo moved."

### Your pattern files
Keep your own copy of your pattern folder, because Yarny does not back it up.

## For developers
Yarny is an Electron app written in plain JavaScript, HTML and CSS. Installing and building need Node.js 22.12 or later. Run these commands in this folder:

| Command | What it does |
| --- | --- |
| `npm install` | Installs the development tools |
| `npm start` | Runs the app from source |
| `npm test` | Tests saving, backups, import, renaming, moving, photo and backup folders, reading materials, tag suggestions, contents of books, finding rounds, reconnecting files, reading e-books, saving links and finding marks on web pages |
| `npm run dist` | Builds `Yarny_Portable.exe` |

| File | Purpose |
| --- | --- |
| `main.js` | App window and file access |
| `preload.js` | Safe connection between the window and `main.js` |
| `data-store.js` | Saving, backups, import, renaming and moving |
| `index.html`, `style.css` | Layout and themes |
| `renderer.js` | Library, search, tags, bookmarks and viewer |
| `progress.js` | Reopening position and line marker |
| `rounds.js` | Finds the written rounds on a page |
| `follow.js` | "Next round" button |
| `notes.js` | Notes and highlights on pages |
| `page-marks.js` | Finds and draws marks on a web page |
| `web-marks.js` | Notes, highlights and line marker for saved links |
| `reconnect.js` | Reconnects renamed or moved files, and lists files that are not shown |
| `link-url.js` | Understands web addresses: videos, times, the same page written in different ways |
| `web-links.js` | Saves links, looks up page names and keeps web pages closed off from the app |
| `links.js` | Add link window, web pages in the viewer and their bookmarks |
| `convert.js` | Makes PDF copies of Word documents and e-books |
| `epub.js` | Reads the chapters and contents of an e-book |
| `join-pdf.js` | Joins the chapters of an e-book into one PDF |
| `word-page.html`, `word-page.js` | Lays out a Word document for its PDF copy |
| `splash\portable.nsi` | Start window and unpacking of `Yarny_Portable.exe`, based on the script of electron-builder (MIT) |
| `splash\use-splash.js` | Gives this script to electron-builder during `npm run dist` |
| `splash\splash.html`, `splash\draw.js` | Design of the start window. After a change, run `node_modules\electron\dist\electron.exe splash\draw.js` to redraw the `splash-*.bmp` pictures |
| `vendor` | docx-preview, JSZip and pdf-lib with their licenses |
| `counter.js` | Counters, repeats, reminders and undo |
| `materials.js` | Finds the materials list in a pattern |
| `tag-suggest.js` | Word lists, filler filter and rules for tag suggestions |
| `tag-review.js` | Shows tag suggestions for one or many patterns |
| `ocr.js` | Reads text in pictures with Windows' built-in text recognition |
| `browse.js` | Tag filter, "Want to make", "Surprise me" and merging tags |
| `book-index.js` | Makes the list of patterns in a book |
| `books.js` | Contents tab and finding patterns inside books |
| `projects.js` | Project details and the "Continue working" row |
| `pdf.min.js`, `pdf.worker.min.js` | PDF.js, which displays PDF pages |
| `tests` | Automated tests |
| `docs\screenshots` | Pictures for this README. They are not part of `Yarny_Portable.exe` |

## License
Yarny was created by Marcel Gaida. © 2026 Marcel Gaida.

Designed and directed by Marcel Gaida, with code written with the help of AI: Google Antigravity for the versions before 1.1.0, and Perplexity from 1.1.0 on.

It is licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it for noncommercial purposes if you give credit to Marcel Gaida. The full text is in [LICENSE](LICENSE).

Electron and PDF.js are separate projects and keep their own licenses. So do the libraries in the `vendor` folder: [docx-preview](vendor/LICENSE-docx-preview.txt) (Apache 2.0), [JSZip](vendor/LICENSE-jszip.md) (MIT) and [pdf-lib](vendor/LICENSE-pdf-lib.md) (MIT). The fonts Montserrat and Inter are free under the SIL Open Font License ([Montserrat](fonts/OFL-Montserrat.txt), [Inter](fonts/OFL-Inter.txt)).
