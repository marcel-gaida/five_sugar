# Changelog

## [1.43.0] - 2027-01-01
### Added
- **KitchenKeeper for Linux**. You build it from the source code, as one file that runs without installation: `KitchenKeeper_Linux.AppImage`. Tags, notes and backups are in a `data` folder next to it, like on Windows. If nothing can be saved there, they are in `~/.local/share/KitchenKeeper`.
- A backup from Windows can be imported on Linux, and the other way around. KitchenKeeper then offers to reconnect the tags, stars and notes with your recipes.
### Fixed
- The small pictures of PDF files and e-books are no longer black with some graphics drivers.
- In a small window, the search box no longer covers the edge of the logo.
- **Printed recipes** saved from a website or YouTube now show their author and source below the title.
- **Printed recipes** with ten or more steps no longer lose the first digit of the step number with wide fonts.
- **YouTube recipes** no longer start their steps with a leftover heading such as "Wet Ingredients:".
- **Companion extension (Chrome, Edge):** when a recipe already exists and the browser asks for access to the folder again, **Save as New** and **Replace** now finish saving. Before, they only led back to the permission page.
- **Companion extension (Firefox):** no needless note when the download folder has a French or Spanish name.
- **Saving files on Linux:** the ending, such as `.pdf`, is added when it is not typed, and KitchenKeeper asks before it replaces a file.
### Known limits on Linux
- It needs a 64-bit Intel or AMD computer.
- Some systems, such as Ubuntu 24.04, block the sandbox of Electron. KitchenKeeper then starts without this extra protection.
- Text in photos and scanned pages can't be read yet, because this uses a part of Windows. KitchenKeeper says so when you open such a recipe to cook.

## [1.42.1] - 2027-01-01
### Fixed
- A saved web page no longer has two scroll bars in a low window.
- In the smallest window, the **Cookbook** button below an open recipe is no longer cut off.
- **Recipe tables** understand "halve", as in "Halve the tomatoes". Before, the box said "add".
### Security
- Only the window of KitchenKeeper itself can use the functions that read, save and delete files. Saved pages and live websites can not reach them.
- The window runs in the sandbox of Electron, and developer switches that could start other code with the program are turned off.
- Names, tags, bookmarks and covers from a backup file or a recipe are always shown as text, so they can not add code to the window. Covers in a backup have to be pictures.
- Downloads of pages and pictures stop at their size limit, even when a website does not say how large they are.

## [1.42.0] - 2027-01-01
### Changed
- **Saved web pages** and recipes you wrote grow with a wide window or the expanded viewer, like PDFs do. In a narrow window they keep their normal size. The zoom buttons work as before, and the line at the top stays in place.

## [1.41.1] - 2027-01-01
### Fixed
- An open PDF, e-book, Word document or picture is fitted again when the window is maximized, made smaller or resized. Before, it kept the size it was opened with.

## [1.41.0] - 2027-01-01
### Added
- **Start window** with the logo, the version and a moving bar, also when KitchenKeeper is not started from `KitchenKeeper_Portable.exe`, which already had one. It closes when the library is on screen.
### Changed
- The main window opens once the library is ready, instead of showing an empty window first.

## [1.40.0] - 2027-01-01
### Added
- **Servings in a cookbook:** below **Yield**, choose **Half**, **Double** or **Triple**, or type how much the recipe makes, for example 2 instead of 4 servings. The ingredients, the yield and a corrected recipe table of this cookbook change, and every line can still be edited. **As written** puts the amounts of the original back.
- The steps are not changed. KitchenKeeper names the steps with amounts to check, and adds a sentence about it to the note of the recipe, which can be edited or removed.
- **Uncheck** in the list of recipe tables, and **Mark as not checked** in the table window, take the mark of a checked table away.
### Changed
- **Continue cooking** only remembers the last three recipes you opened. When you hide one or mark it as cooked, no older recipe takes its place.

## [1.39.0] - 2027-01-01
### Changed
- **Shopping list:** an ingredient that a recipe needs more than once is one line with every amount, such as "Sugar (74g; 1 teaspoon)" or "Salt (1/2 teaspoon; pinch)". This applies to **Load ingredients from recipe**, **Add to shopping list**, and the lists for one recipe and by recipe, also when they are copied, exported or sent. **By ingredient** still adds up equal units.
### Fixed
- When a recipe lists all ingredients first and then again for each part, they are put on the shopping list only once.
- The same line in two parts of a recipe, such as "1 cup butter" for the cake and for the frosting, is no longer left out of the shopping list.

## [1.38.0] - 2027-01-01
### Added
- **Part headings**, such as "Dough" and "Filling", above the ingredients and steps in **Start cooking** and in print, when the recipe names its parts.
- **Duplicate** a cookbook, next to **Delete** in the **Cookbooks** list, for example to make a gift version. The copy has the same recipes, sections and settings, and changes in one do not change the other.
### Changed
- After **Add from URL**, the library goes to the new recipe and marks it for a few seconds. A search or filter that would hide it is cleared.
### Fixed
- An ingredient that is needed in two parts of a recipe, such as butter for the cake and for the frosting, is listed in both.
- In a PDF with the ingredients in two columns, the second column stays with its part.

## [1.37.0] - 2027-01-01
### Added
- **Recipe tables in the cookbook**, as an option under **Extra pages**. They are off until you turn them on, and you choose which recipes get one. Each table has its own page after the recipe, in the PDF and in the EPUB, with your corrections and with the measures you chose.
- A table that is too wide for the page is set a little smaller or turned on its side. A very long one continues on the next page.
- A reminder to double check the tables, because they are made automatically and can be wrong. **Mark as checked** in the table window keeps track. Before an export, KitchenKeeper names the tables that are not checked yet. When the recipe is changed, its table has to be checked again.

## [1.36.0] - 2027-01-01
### Added
- **Page size** of a cookbook: **US Letter**, **A4** or **6 × 9 in**, in the **Export** window and at the top of the **Preview**. US Letter is the default and looks the same as before. The choice is kept for each cookbook and is also used for the layout and for printing a single recipe.

## [1.35.0] - 2027-01-01
### Added
- **Save and close** when you prepare an open recipe for a cookbook. It saves the draft and goes straight back to the recipe.
- **With US** and **With metric** when a cookbook is exported as a PDF or an EPUB, and in its preview. The other measures are added in brackets in every recipe that needs them. **As written** is the default, and the choice is kept for each cookbook.

## [1.34.0] - 2027-01-01
### Added
- **US** and **Metric** above an open recipe whose ingredients are known. The other measures are shown in brackets next to the ones in the recipe: "2 cups (240g) flour" or "240 g (2 cups) Mehl". The cookbook page, the recipe table, cooking, printing and the shopping list show them too. The choice is remembered for each recipe, and the recipe itself is not changed.
- Temperatures, and sizes in inches or centimeters, are converted in the ingredients and steps: "350°F (175°C)". Spoons stay as they are.
- It works for recipes in English, German, French and Spanish.
### Fixed
- Ingredients and steps of Spanish recipes are found, and German, French and Spanish cups, spoons and grams are counted correctly in **Half**, **Double** and **Triple**.
- "1.000 g" is read as one thousand grams.

## [1.33.0] - 2027-01-01
### Changed
- **Original**, **Cookbook** and **Recipe table** are shown above every open recipe. A view the recipe is not prepared for is greyed out. It says what to do, and a click offers to prepare the recipe for a cookbook.

## [1.32.0] - 2027-01-01
### Added
- **Half, Double, Triple** or any amount, above an open recipe whose ingredients are known: recipes in a cookbook and recipes written in KitchenKeeper. The cookbook page, the recipe table, cooking, printing and the shopping list use the chosen amounts. The recipe itself is not changed. Cups, spoons and counted items are rounded to the nearest usable fraction.
- **Triple** in **Start cooking**.
### Fixed
- Amounts such as "Garlic: 2 cloves", "2 and 1/2 cups" and "0.7 ounce" are converted correctly.

## [1.31.2] - 2027-01-01
### Changed
- Browser extension 1.4: recipes are saved in the folder **Online** (or **Online Recipes**) of the recipe folder you choose, from the first one on. The folder is made if there is none, and the options show where recipes go. Recipes from Firefox go to the same folder.

## [1.31.1] - 2027-01-01
### Changed
- A file with a table of contents always shows it when you open it. Closing the list only counts until the file is opened again.
- This is also true for files with 40 pages or fewer, when they bring their own table of contents, or when a list was made for them.

## [1.31.0] - 2027-01-01
### Changed
- An open recipe has three views next to each other: **Original**, **Cookbook** and **Recipe table**. The table is shown in the same place as the recipe, the zoom buttons work for it, and the choice is remembered for each recipe. It replaces **File > Recipe Table**.
- Recipes you wrote in KitchenKeeper have **Original** and **Recipe table**, also when they are not in a cookbook.
- The search bar at the top grows with the window and stays in the middle.

## [1.30.1] - 2027-01-01
### Added
- Recipe table: click the name above a table to rename it, or to remove it.
### Changed
- When the parts of a recipe come together, the table is named after the dish, such as "Cake", and no longer after the last thing to do, such as "Assemble".

## [1.30.0] - 2027-01-01
### Added
- "Recipe Table" in the File menu, and "Table" in the cookbook: the whole recipe as one table, with the ingredients on the left and each step as a box next to what goes into it (Tabular Recipe Notation, invented by Michael Chu for Cooking For Engineers). It works offline, for recipes in a cookbook and recipes written in KitchenKeeper.
- Click a box of the table to correct its text or where it goes, or to add and remove steps and ingredients. Corrections are kept with the recipe.
- Print the table or save it as a PDF, on a landscape page with the author or the source.

## [1.29.2] - 2027-01-01
### Changed
- "Add from URL" closes after a recipe or a link is saved and shows the whole library. If something could not be saved, it stays open with the message.

## [1.29.1] - 2027-01-01
### Changed
- "Root Folder" is now called "Library location" in every list of folders, like in the sidebar.

## [1.29.0] - 2027-01-01
### Changed
- The settings open in a window in the middle of the screen instead of a panel on the right. A menu on the left has four pages: Appearance, Recipes, Library, and Backup and data.
- Each setting has one line with a short explanation. On and off are switches, and the choice for the notes panel is a list.
- The window closes with the x, the Esc key or a click next to it. It opens on the page you used last, until KitchenKeeper is closed.
- The buttons under Library show when they are working and when they are done.

## [1.28.1] - 2026-12-31
### Fixed
- "Write a recipe" starts with an empty author. It no longer fills in the name from your cookbook or from the last recipe you wrote.
- "Add from URL": some YouTube recipes were still named "CLICK FOR RECIPE", because of an invisible character in the description. They get the title of the video now.

## [1.28.0] - 2026-12-31
### Added
- "Write a recipe" in the toolbar: type a recipe of your own and see the finished page next to it while you type. It is saved as an offline page that looks like a page of the cookbook, in the folder you choose. Like every recipe it has search, tags, notes, "Start cooking", the shopping list and the cookbook.
- The cover of such a recipe is your own picture, or it is drawn from its name: the words choose the drawings, for example a cake and an apple for "Apple Cake". "Another look" changes the colors and the arrangement. The cover is also the picture on the card.
- An author or a source is required before the recipe can be saved.
- "File" > "Edit Recipe" changes a recipe you wrote. A new name also renames the file, and tags, stars and notes stay.
- What you typed is kept when KitchenKeeper is closed before you save.

## [1.27.0] - 2026-12-31
### Added
- If the description of a video links to the full recipe on a website, "Add from URL" offers "Use the recipe from there". It reads that page and saves it with its own author and source. The video, its author and its link are at the top of the saved page.
- Play the video of a saved Instagram post or YouTube video: click the play button on the picture. It plays in the recipe, and "Close video" brings the picture back. Nothing is loaded from Instagram or YouTube before you click. Without internet the page shows the picture. This also works for posts saved with version 1.26.0.
### Fixed
- A description that starts with words such as "Click for recipe" no longer gives the recipe that name.

## [1.26.0] - 2026-12-31
### Added
- "Add from URL" takes the recipe out of the description of an Instagram post or a YouTube video. The side panel shows its name, ingredients and instructions, and you can correct them before you save. Recipes with several parts, such as cake, syrup and frosting, keep their headings. The saved page works offline and names the author and the post. The video itself is not saved.
- If the description can't be read, or the recipe is somewhere else, for example in a comment, paste the text under "Original description" and click "Find the recipe in this text".
### Changed
- "Add from URL" has two steps for every website: "Continue" reads the page, then you check the name and the folder and save. The same goes for "Save as link".
- A YouTube video is no longer always saved as a link. If its description has no recipe, the link is suggested.
- In the cookbook, a line in the instructions that ends with a colon is a heading, as in the ingredients.

## [1.25.0] - 2026-12-31
### Added
- Cards show whether a recipe is in one of your cookbooks. A closed book means the recipe is in a cookbook. An open book with a number shows how many recipes of a book are in one. Point at the mark to see which cookbook.
- Print a single cookbook page: "File" > "Print Cookbook Page" in an open recipe, or "Print page" while you edit it in the cookbook. The page needs an author or a source, like the cookbook itself. "Printing margins" decides whether the thin line is printed.
- A start window shows that KitchenKeeper is opening and how far it is.
### Changed
- The window with "Buy me a coffee" also comes before a recipe is printed or saved as a PDF.
- The license is now CC BY-NC 4.0, the same as Yarny. "About" shows it together with the copyright.
### Fixed
- The edge of a printed recipe is white in every theme. It had the background color of the theme before.

## [1.24.0] - 2026-12-31
### Added
- A recipe that is in one of your cookbooks can be shown in the layout of the cookbook when you open it in the library. "Original" and "Cookbook" in the bar above the recipe switch between the two. Each recipe opens the way you left it. Notes, bookmarks and thumbnails belong to the original, so using them shows it.

## [1.23.0] - 2026-12-31
### Added
- The browser extension also works in Firefox (140 or newer). "Set Up Browser Companion" puts it in the folder `companion\firefox`. Firefox saves a recipe in Downloads, in the folder "KitchenKeeper", and KitchenKeeper moves it into your recipe folder when you open it or switch to it. A recipe with the same name is never replaced.

### Changed
- The setup window has steps for Chrome, Edge and Comet, and steps for Firefox.

## [1.22.0] - 2026-12-31
### Changed
- "Printing margins" is a button in the top bar of the cookbook. It is always there: in the list, in a recipe and in the preview. It is colored while the thin line around the pages is on. It replaces the two checkboxes in the preview and in "Layout".

## [1.21.0] - 2026-12-31
### Added
- Before a cookbook is saved as a PDF or an EPUB, a small window says that KitchenKeeper is free and offers a link to buy the developer a coffee. The cookbook can be saved either way.

## [1.20.0] - 2026-12-31
### Added
- The Tag Manager opens with a button at the top right. You can add, rename, color, duplicate, merge and delete tags. Merging and deleting can be undone while it is open, and a backup is made before merging.
- "Add tag" in an open recipe shows all your tags when you click it. Click a tag to put it on the recipe, or click it again to take it off. "Tags" in the menu "Mark" leads there too.
- Words of the index are colored in the text of a recipe in the cookbook: filled when you chose them, underlined when KitchenKeeper found them.

### Changed
- "Mark for index" stays on until you click "Done". Click a word to put it in the index and click it again to take it out, or drag over several words. The chosen words are listed above the text, in place of the field "Index words".
- "Start cooking" and "Cookbook" are at the bottom right of an open recipe, in one bar with the bookmark and the page numbers. The bar at the top has "File", "Mark" and "Tools".
- Tags are the same in upper and lower case, so "cookies" and "Cookies" can't both be created.

### Fixed
- Index words in capitals are written like the others: "CHOCOLATE", "Chocolate" and "chocolate" are one entry, "Chocolate".
- The name, the tags and the bars of an open recipe can no longer be scrolled out of view.
- Deleting a tag did not clear it from the suggestions you had closed.

## [1.19.0] - 2026-12-31
### Added
- "Show printing margins" turns the thin line around the pages of a cookbook on or off. It is in the preview and in the layout of a recipe, and counts for the PDF and the cover of the EPUB.

### Changed
- The bar of an open recipe has the menus "File", "Mark" and "Tools". "Start cooking" and "Cookbook" stay in the bar.

### Fixed
- The first line of a numbered step was not shown as used in the cookbook, and marking it added it a second time. The same happened with the short last line of a step.
- Marking a line that is already in the right part changes nothing. Extra lines left by this error are removed when you mark a line of that part again.

## [1.18.0] - 2026-12-31
### Added
- Several cookbooks. "Cookbooks" in the sidebar lists the ones you are working on. With more than one, KitchenKeeper asks which one a recipe goes to.
- "Save draft". Closing or switching with changes asks whether to save or discard them.
- A dedication on its own page after the cover.
- An index at the end of the book, if you want one. It finds words from the names and ingredients. You can leave words out, add your own, or select words in a recipe and click "Mark for index".
- A short guide when you open the cookbook for the first time. "?" shows it again.
- "New notes" next to a recipe whose notes in the library changed after it was added. You choose whether to add them.
- "Generated with KitchenKeeper" in small print on the last page.

### Changed
- An author or a source is required for every recipe before a cookbook can be exported.
- The cover says "Collection by" and your name.
- The section is a colored tag behind the name of each recipe. Click it to choose another section. While you drag a recipe, the sections it can go to are outlined.
- One "Export" button for PDF and EPUB.
- A recipe that is already in another cookbook is copied with the corrections you made there. After that, each cookbook has its own version.

## [1.17.0] - 2026-12-31
### Added
- "My cookbook": collect recipes in a cookbook of your own. Add an open recipe, several selected recipes, or a single recipe out of a book.
- Sections with your own names. Select recipes and move them to a section, or drag them there. Each section is sorted from A to Z or in your order.
- The text of a recipe is taken over into the layout of the cookbook. Where that goes wrong, mark lines of the original as name, yield, introduction, ingredients, instructions, note, times, author or source. The recipe file is not changed.
- Your notes are printed below the recipe, and the source at the end of it.
- "Save as PDF" and "Save as EPUB", with a cover, a table of contents with links and a page for each section.

### Fixed
- "Start cooking" left out steps that name an amount, such as "Warm the milk, 1 cup of the cream...".
- "Start cooking" mixed up lists of steps that are side by side on a page.

## [1.16.0] - 2026-12-31
### Changed
- PDFs, cookbooks and e-books open with a new PDF reader (PDF.js 6.5.438 instead of 3.11.174), which gets security fixes again. Large cookbooks are read faster.
- Newer build tools for the portable program.

### Fixed
- Japanese, Chinese and Korean text whose font is not in the PDF is shown. Before, it was missing.

## [1.15.0] - 2026-12-31
### Changed
- "Add from URL" needs only the address: paste it and press "Save" or Enter. The name comes from the recipe on the page.
- The folder you choose is remembered for the next recipe. The panel says where the recipe will be saved.
- Name, folder and "Save as link" are under "More options".

### Fixed
- The close symbol of "Add from URL" and "About" was nearly invisible in the dark themes.

## [1.14.1] - 2026-12-31
### Changed
- The settings explain when you need the browser extension: for recipes behind a login. "Add from URL" is enough for most others.

## [1.14.0] - 2026-12-31
### Added
- "Print" in an open recipe: a clean sheet with the title, picture, ingredients for the servings you choose, steps and your note. "Save as PDF" keeps the same sheet as a file. In a cookbook, it prints the recipe on the open page.

### Changed
- In a narrow window, "Print" and "Delete" show only their icon.

### Fixed
- The second amount in "3 ounces/½ cup" is now changed too when you cook or print for more or fewer servings.

## [1.13.0] - 2026-12-31
### Added
- One shopping list for all recipes, with the bag button at the top. Sort it by recipe or by ingredient, and add items that belong to no recipe. By ingredient, amounts with the same unit are added up. Your existing lists are kept.
- Folders, recipe cards and stars can be used with the keyboard: Tab to move, Enter to open, the arrow keys for stars.

### Changed
- "Library Location" shows the folder inside your library, such as "Recipes / Ice Cream", and a click opens that folder in KitchenKeeper. "Show in Explorer" is below it.
- A folder also shows the recipes in its subfolders, so the number next to it is right.
- Small icons show only the symbol, without the word.

### Fixed
- Timers are still there after KitchenKeeper was closed. A timer that ran out in the meantime is shown as done.

## [1.12.0] - 2026-12-31
### Added
- The search looks inside recipes: name first, then ingredients, then the text. Each card says where the word was found.
- "Cook with...": enter what you have and see the recipes that use most of it.

### Fixed
- Words such as "one" or "recipe" no longer find every recipe because of the folder path on your computer.

## [1.11.2] - 2026-12-31
### Changed
- The logo and all icons of the app and the browser extension now say KITCHENKEEPER.

## [1.11.1] - 2026-12-31
### Fixed
- A note pinned near the end of a page no longer disappears before you can type.
- The contents of a book no longer list "Ingredients" or "Instructions" for every recipe.

## [1.11.0] - 2026-12-31
### Changed
- Updated to Electron 45, the same version as Yarny, for current security fixes.

## [1.10.0] - 2026-12-31
### Added
- "Save as link" in "Add from URL", for cooking videos and live web pages. Links open inside KitchenKeeper and go back to where you stopped. Links without a chosen folder are kept in "Online Recipes".
- Bookmarks in videos keep the time.
- "Highlight" in an open recipe: drag over text to highlight it, or click a spot to pin a note there. All of them are listed in the annotation panel. The recipe file is not changed.
- Stars, tags and a note for a single recipe in a cookbook, below the contents list. The search and the tag and rating filters find them.
- "Clear website data" in the settings removes cookies of pages opened from links.

### Changed
- A video address in "Add from URL" is saved as a link, because an offline copy has no video.
- In a narrow window, more buttons above an open recipe show only their icon.

## [1.9.0] - 2026-12-31
### Added
- "Start cooking" in an open recipe: large steps with the current one marked, and a big "Next step" button. The arrow keys work too. The screen stays on.
- Half, double, or any number of servings. The size of cans and pans stays as it is.
- "Grams" shows the weight of common ingredients that are only given in cups or spoons.
- Click a time in a step, such as "25 minutes", to start a timer. Several can run at once, and they stay on screen in the whole app.
- Photographed recipes and scanned pages can be read, for cooking and for the shopping list. This happens on your computer.

### Changed
- The clock button starts a timer in KitchenKeeper instead of opening the Windows clock.
- "Load ingredients from recipe" uses the servings chosen for cooking.

## [1.8.0] - 2026-12-31
### Added
- Recipes open at the page, zoom and place where you left them.
- "Continue cooking" above your recipes shows the last three you opened. Mark one as cooked or hide it there.
- "Cooked" in an open recipe: want to cook, the dates you cooked it, a photo of the dish and a note for next time. The note shows when you open the recipe again.
- Filters for tags (several at once, or untagged) and for want to cook, cooked and not cooked yet. A line shows which filters are on.
- "Surprise me" picks a recipe from what is on screen.
- Sorting by date added and by last opened.
- Suggested tags in an open recipe, and "Suggest tags" in the Tag Manager for many recipes at once. Nothing is tagged without a click.
- "Export" includes the photos of your dishes.

### Changed
- Buttons and recipe cards no longer lift or cast a shadow when you point at them.
- The delete window follows the theme.

### Fixed
- Bookmarks in saved web pages go to the right place. Bookmarks made there before still start at the top.
- A page stays where it was when you zoom or a panel opens.
- The open folder is highlighted in the Solarized theme too.

## [1.7.0] - 2026-12-31
### Added
- "Set Thumbnail" in an open recipe: drag over the part you want to show, or choose a picture from your computer. "Use original" brings the automatic one back.
- The rating filter has each number of stars, "Not rated", and "or more", as in Yarny.

### Changed
- The window, panels and bars are solid. Nothing shows through them any more.
- The "Add Bookmark" button is as small as the other buttons.
- Sorting by rating puts recipes without stars last in both directions. Equal ratings are sorted by name.
- Changing the stars updates the list at once while it is sorted or filtered by rating.

## [1.6.2] - 2026-12-31
### Fixed
- The last row of recipes and the bottom of the sidebar are no longer cut off.
- The icon in the "Convert" panel matches the other icons.

## [1.6.1] - 2026-12-31
### Added
- The extension renews access to your folder with one click on "Allow Access", and then saves the waiting recipe by itself.

### Fixed
- "Add from URL" works. It makes the same clean copy as the extension, and says when a website needs your browser instead.
- "Add from URL" can save into the root folder, and a scan no longer changes the chosen folder.

## [1.6.0] - 2026-12-31
### Added
- E-books (.epub) and Word documents (.docx) open like PDFs. A PDF copy is made the first time and kept in `data\copies`.
- Contents list for cookbooks: jump to a recipe, add your own pages, and find recipes inside books from the main search.
- "Load ingredients from recipe" in the shopping list reads them from web pages, PDFs, e-books and Word documents.
- A label next to the name shows the kind of file that is open.

### Changed
- The page arrows have their own bar below the page. Page Up and Page Down work too.
- "Show file extensions" now applies to the open recipe and the bookmarks as well.
- Line icons replace the emoji in the altitude adjuster.

## [1.5.0] - 2026-12-30
### Added
- The browser extension saves a clean copy: no ads, pop-ups, sticky bars or scripts, with pictures, styles and fonts inside the file.
- Pictures that need your login are saved too. If a picture can't be saved, the extension says how many.
- A saved name that already exists is asked about: "Save as New" or "Replace".
- Older saved pages with pictures that are only on the website show a note.
- "Set Up Browser Companion" copies the extension next to the app.

### Changed
- Scripts in saved pages never run. Links in them open in your browser.
- "Jump to Recipe" reacts only to real jump links and buttons.
- The app needs no local server and no Windows registry entry. An entry from an older version is removed during setup.
- The app opens only web links, and refuses permissions such as camera and location.

### Fixed
- Names, tags and notes with special characters are shown as text.
- Pictures in older saved pages are not shown twice.

## [1.4.0] - 2026-12-30
### Added
- Automatic daily backups of tags, stars, notes and settings. Settings shows the folder, and you can choose another one.
- A damaged data file is restored from the newest backup.
- Recipes renamed or moved outside KitchenKeeper can be reconnected with their tags, stars and notes.
- Folders can be renamed. Everything inside keeps its details.
- "Hidden recipes and folders" in Settings shows them again.
- The export is a full backup with tags and settings. Older exports can still be imported.

### Changed
- "Remove from KitchenKeeper only" hides the recipe and keeps its details.
- Deleted recipes and folders go to the Recycle Bin, and the questions say so. A restored file has its details again.
- "Import backup" and "Clear all data" save a backup first.
- Names keep their spaces and dots.
- The small backup file in the recipe folder is no longer written. It is still read when there are no details.

### Fixed
- If the recipe folder can't be reached, for example because a drive is unplugged, KitchenKeeper says so and keeps everything.
- Renaming, moving and saving web pages never replace another file.
- Moving recipes to another drive works.
- A change made during a scan is no longer missed.
- Failed saves show a message.

## [1.3.0] - 2026-12-30
### Changed
- The app is called KitchenKeeper everywhere.
- The code is split into one file per topic, and every function exists only once.
- The built app no longer includes the data folder or old scripts.

### Fixed
- One arrow key press moves one page, and one zoom click changes the size by 25%.
- An annotation bookmark is saved once, and questions such as "Delete" are asked once.
- The folder picker opens once.
- Buttons work while the folder is being scanned.
- "Cancel" on "Re-index all thumbnails" stops it.
- "Resume" continues making thumbnails.
- Adding or removing tags for several recipes works.
- Tags removed in the tag manager stay removed.
- Pressing Enter in the tag field no longer creates empty tags.
- The "Move" button for several recipes works, also into the main folder.
- Renaming or moving a recipe keeps its tags, stars, bookmarks, notes and shopping list.
- Moving a recipe never replaces a file with the same name.
- Two changes saved at the same moment are both kept.
- The switches for file extensions and compact grid show the current setting.
- Damaged characters in messages, the altitude guide and the shopping list text.

## [1.2.0] - 2026-07-10
### Added
- Added 'Enter' key support to quickly create new tags in the Tag Manager.

### Changed
- Replaced bright system scrollbars with custom, slim, dark-themed scrollbars for better visual cohesion.
- Improved the Tag Manager color picker with a clean, rounded circular design.
- Refined the "About / Info" icon button to look more balanced, modern, and cohesive with the UI.
- Renamed "Reading & Cooking" settings to "Reading" and removed the "Keep screen awake" feature.
- Converted "Annotation Behaviour" and "Altitude adjustments" radio buttons into cohesive toggle switches.
- Lightened the "Library Location" font color in the Solarized theme for enhanced readability.
- Updated "Add Bookmark" buttons to use solid primary styling instead of translucent backgrounds for improved visibility.
- Adjusted file grid view so recipe titles align properly to the left edge.
- Made the Tag Autocomplete and Convert dropdown backgrounds fully opaque to prevent text bleed-through.

### Fixed
- Fixed an issue causing pagination arrows to skip pages.
- Fixed corrupted mojibake characters appearing in star ratings inside the open file viewer.
- Reconnected a broken event listener preventing the Conversion Calculator from opening.
- Fixed an issue causing a visual delay in the Tag Manager when adding or removing tags by separating UI updates from background filesystem saves.
- Resolved a critical bug causing custom tag colors (like dark red) to not render properly by syncing the `globalTags` and `tagLibrary` datasets.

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
