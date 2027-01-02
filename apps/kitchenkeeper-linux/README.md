# KitchenKeeper for Linux

A recipe organizer and viewer for Linux. KitchenKeeper works with the recipe files already on your computer, with no account and no subscription.

**Current version: 1.43.0** (see the [changelog](CHANGELOG.md))

This folder is the source code of the Linux version. There is no ready-made download, so you [build it yourself](#build-and-start) with a few commands. For Windows, use [KitchenKeeper for Windows](../kitchenkeeper).

**How it was tested:** in Ubuntu 22.04 on a simple test screen, with virtual printers. It was not tested on a full Linux desktop or with a real printer. If something does not work, please [open an issue](https://github.com/marcel-gaida/five_sugar/issues).

![KitchenKeeper library with folders on the left, the Continue cooking row at the top and recipe cards with stars and tags](docs/screenshots/library.png)

Recipe names, covers and pages in the screenshots are blurred on purpose. The recipes you can read were written for this guide.

New here? The [how-to](docs/HOW-TO.md) explains KitchenKeeper step by step.

## Features

### Organize your recipes
- Browse a folder of recipes and its subfolders: PDF files, e-books (.epub), Word documents (.docx), pictures and saved web pages.
- Add tags and 1 to 5 stars. Click **Add tag** in an open recipe to choose from your tags or make a new one. The **Tag Manager** at the top right renames, colors, merges and deletes tags, and suggests new ones.
- Search by name, ingredient, text, folder and tag. The search also finds recipes inside your cookbooks.
- **Cook with...** shows the recipes that use most of the ingredients you have.
- Filter by file type, stars, tags, or **Want to cook**, **Cooked** and **Not cooked yet**.
- Sort by name, rating, date added or last opened.
- **Continue cooking** shows the last three recipes you opened. When you hide one, no older one takes its place.
- **Surprise me** picks one for you.
- **File > Set Thumbnail** uses a part of the recipe, or a picture from your computer, as its cover.
- If you rename or move files outside KitchenKeeper, it can reconnect their tags, stars and notes.

### Cook
![Start cooking with the ingredients on the left, large steps on the right and a running timer](docs/screenshots/cooking.png)

Open a recipe and click **Start cooking** at the bottom right.

- The current step is large, and the screen stays on. Use **Next step** or the arrow keys.
- Choose half, double, triple, or any number of servings. **Grams** shows the weight of common ingredients that are given in cups or spoons.
- Click a time in a step, such as "35 minutes", to start a timer. Several can run at once.
- Add the ingredients to the shopping list for the servings you chose. The bag button at the top shows one list for all recipes, sorted by recipe or by ingredient. An ingredient that a recipe needs in several parts is one line with every amount, such as "Salt (1/2 teaspoon; pinch)".
- Parts that the recipe names, such as "Dough" and "Filling", have a heading above their ingredients and steps, here and in print.
- **File > Print** makes a clean sheet of the recipe, on paper or as a PDF.
- **Recipe table**, above the recipe, shows the whole recipe as one table, to print as a short version. See [Recipe tables](#recipe-tables).
- **Mark > Cooked** saves the date, a photo of your dish and a note for next time.
- Under **Tools**, **Convert** changes cups and spoons to grams, and **Altitude** helps with baking high above sea level.

Text in photographed recipes and scanned pages can't be read on Linux yet, because this uses a part of Windows.

### Cookbooks
![A book with its contents list, and the stars, tags and note of one recipe](docs/screenshots/book-contents.png)

Files with a table of contents always open with a clickable list of their recipes next to the page. **Contents** hides it until you open the file again. Each recipe in a book can have its own stars, tags and note. In a file with 40 pages or fewer, open **Contents** and click **Look for recipes**. If a recipe is missing, open its page and click **Add this page**.

### Write a recipe
![Writing a recipe, with the finished page and its drawn cover next to the form](docs/screenshots/write-recipe.png)

Click **Write a recipe** at the top to enter a recipe of your own. The page next to the form shows how it will look, in the style of a cookbook.

- **Cover:** use your own picture, or let KitchenKeeper draw a cover from the name of the recipe. **Another look** changes the colors and the arrangement.
- **Author or source:** one of them is required, so that it is always clear where a recipe comes from.
- **Changes:** open the recipe and choose **File > Edit Recipe**.

The recipe is saved as an offline page in your folder and works like every other recipe.

### Your own cookbook
![Your own cookbook with sections on the left and its recipes](docs/screenshots/cookbook.png)

Collect recipes in a cookbook of your own and save it as a PDF to print, or as an EPUB.

1. Open a recipe and click **Cookbook**, or select several recipes and click **Add to cookbook**. For one recipe out of a book, open the recipe in the book first.
2. Open **My cookbooks** at the top. Add sections, then choose the section in the tag behind the name of a recipe, or drag the recipe onto a section. Each section can be sorted from A to Z or in your own order.
3. Click a recipe to check it. If something is missing or in the wrong place, mark the lines in the original and click what they are, for example **Ingredients**. If you came from an open recipe, **Save and close** takes you back to it. To have the recipe for another number of servings in this cookbook, change it below **Yield**.
4. Add a dedication, recipe tables or an index under **Extra pages** if you like. To choose the words of the index, open a recipe in the cookbook, click **Mark for index** and then the words in the text. **Preview** shows the finished pages. **Printing margins** in the top bar turns the thin line around the pages on or off.
5. Click **Save draft** to keep your work. Click **Export** to make the PDF or the EPUB. Every recipe needs an author or a source first. In the same window, and in the preview, **With US** or **With metric** adds these measures in brackets in the whole book, and **US Letter**, **A4** or **6 × 9 in** sets the page size of the PDF. KitchenKeeper is free, so a small window asks whether you would like to buy me a coffee before the file is saved. You can save either way.

To make another version of a cookbook, for example as a gift, point at it in the **Cookbooks** list and click **Duplicate**. The copy is a cookbook of its own.

**Original**, **Cookbook** and **Recipe table** are above every open recipe. The last two are greyed out until the recipe is in a cookbook, and a click on them offers to prepare it. After that, they switch between the original, the layout of the cookbook and the recipe as one table. KitchenKeeper remembers your choice for each recipe. **File > Print Cookbook Page** prints only this recipe.

### Half, double or triple a recipe

Above an open recipe from your cookbooks, or one you wrote in KitchenKeeper, choose **Half**, **Double** or **Triple**, or type how much you want to make. The cookbook page, the recipe table, **Start cooking**, printing and the shopping list all use the new amounts. The recipe itself is not changed, and it is back to **As written** when KitchenKeeper is opened again.

Next to it, **US** and **Metric** show the other measures in brackets, such as "2 cups (240g) flour" or "240 g (2 cups) Mehl". Temperatures, and sizes in inches or centimeters, are converted in the steps too. Spoons stay as they are. It works for recipes in English, German, French and Spanish, and the choice is remembered for each recipe.

With **Half**, **Double** or **Triple**, only the ingredients and the yield change. Amounts, times and pan sizes in the steps stay as written.

### Recipe tables
![A recipe as one table that is read from left to right](docs/screenshots/recipe-table.png)

**Recipe table**, next to **Original** above an open recipe, works for recipes in your cookbooks and for recipes you wrote in KitchenKeeper, because their ingredients and steps are known. In the cookbook, the button is called **Table**.

- The ingredients are on the left. Each box to the right is a step, as tall as everything that goes into it. Read from left to right.
- The table is made on your computer by simple rules, in English, French and German, and it can be wrong. Click a box to change the text, choose what it goes into, or add and remove steps. Click the name above a table to rename it.
- Your corrections are kept. **Make again** removes them.
- **Print** and **Save as PDF** put the table on a landscape page, with the author or the source.
- To have tables in your cookbook, click **Recipe tables** under **Extra pages**, turn them on and tick the recipes. Each table gets its own page after the recipe. Please double check every table and click **Mark as checked**. You can take the mark away again at any time. KitchenKeeper reminds you before an export.

This way to write a recipe was invented by Michael Chu for [Cooking For Engineers](http://www.cookingforengineers.com).

A closed book on a card means that the recipe is in one of your cookbooks. An open book with a number shows how many recipes of a book are in one.

**Cookbooks** in the sidebar lists all the cookbooks you are working on. Each one has its own copy of a recipe.

The book gets a cover, a table of contents, your notes and the source of each recipe. Your recipe files are not changed. The cookbook is for your own use. Ask the authors before you share or sell it.

### Highlights and notes
![A saved recipe with a highlighted ingredient and a pinned note](docs/screenshots/highlight.png)

Click **Mark > Highlight**, then drag over text to highlight it, or click a spot to pin a note there. Your recipe files are never changed.

### Themes
| Graphite Amber | Solarized |
| --- | --- |
| ![Library in the dark Graphite Amber theme](docs/screenshots/theme-dark.png) | ![Library in the dark Solarized theme](docs/screenshots/theme-solarized.png) |

The light theme in the first picture is Cream Teal.

## Save recipes from the web
![Add from URL with the name, ingredients and instructions found in the description of a post](docs/screenshots/add-url.png)

Click **Add from URL**, paste the web address and click **Continue**. Check the name, which you can change, and the folder, then click **Save**. KitchenKeeper remembers the folder you last chose. After saving, the library goes to the new recipe and marks it for a few seconds.

- **Save** keeps a clean copy that works offline, without ads, pop-ups or scripts. "Jump to recipe" still works.
- **Instagram and YouTube:** the recipe is taken from the description, and you can correct the ingredients and instructions before you save. The page names the author and links to the post. If the description only links to the full recipe, KitchenKeeper offers to read that page instead. Click the picture to play the video in the recipe. The video is not saved, so it needs the internet; offline you see the picture. Private posts can't be read, but you can paste their text.
- **Save as link** keeps only the address and opens the live page.

### Browser extension (optional)
Some websites only show a recipe in your own browser, for example when you need to be signed in. The extension saves the page you have open.

1. In KitchenKeeper, open **Settings**, choose **Recipes** and click **Set Up Browser Companion**. This puts the extension in the folder `companion` next to the app.
2. Add it to your browser as described below.
3. Right-click a recipe page and choose **Send to KitchenKeeper**.

**Chrome, Edge and Comet:** Open `chrome://extensions` (in Edge `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and choose the folder `companion/extension`. In the options of the extension, choose your main recipe folder. Recipes are saved in its folder **Online** (or **Online Recipes**), which is made if there is none. Your browser may ask for access to the folder again after a restart. Choose **Allow on every visit** if it offers that.

**Firefox (140 or newer):** Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and choose `companion/firefox/manifest.json`. Firefox removes the extension when it closes, so repeat this after a restart. Firefox saves recipes in `Downloads/KitchenKeeper`. KitchenKeeper moves them into the same **Online** folder when you open it or switch to it.

## Build and start
You need a 64-bit Intel or AMD computer, Git, and [Node.js](https://nodejs.org) 22.12 or later.

1. Download the code and build the app:

   ```bash
   git clone https://github.com/marcel-gaida/five_sugar.git
   cd five_sugar/apps/kitchenkeeper-linux
   npm ci
   npm run dist:linux
   ```

2. Copy `dist/KitchenKeeper_Linux.AppImage` into a folder of its own, for example `KitchenKeeper` in your home folder. It is one file that runs without installation.
3. Double-click it and choose the folder with your recipes. If your system asks, allow it to run as a program.

The folder `data` is made next to the file. If nothing can be saved there, it is in `~/.local/share/KitchenKeeper`. If the file does not open, start it with `./KitchenKeeper_Linux.AppImage --appimage-extract-and-run`.

Text in photos and scanned pages can't be read on Linux yet. Some systems, such as Ubuntu 24.04, block the sandbox of Electron, an extra protection around the window. KitchenKeeper then starts without it.

## What to know
- Copy-protected e-books, Kindle files and older Word files (.doc) can't be opened.
- Some books and scanned pages have a layout that KitchenKeeper reads only partly.
- Highlights and pinned notes don't work on live pages opened from a link.
- Saving is for your own use. Please respect the rights of the people who wrote the recipes.

## Your data and backups
Your recipes stay in your own folder. Tags, stars, notes and settings are saved in the folder `data` next to the app, so keep the two together when you move the app.

- KitchenKeeper makes a backup on each day you change something. You can choose the backup folder in **Settings**, under **Backup and data**.
- **Export** saves your details and the photos of your dishes in one file. **Import backup** restores them.
- Backups don't include the recipe files. Keep your own copy of your recipe folder.

## For developers
KitchenKeeper is an Electron app written in plain JavaScript, HTML and CSS. Installing and building need Node.js 22.12 or later. Run these commands in this folder:

| Command | What it does |
| --- | --- |
| `npm ci` | Installs the development tools |
| `npm start` | Runs the app from source |
| `npm test` | Runs the automated tests |
| `npm run dist:linux` | Builds `KitchenKeeper_Linux.AppImage` in the folder `dist` |

| File | Purpose |
| --- | --- |
| `main.js`, `preload.js` | App window, file access and the safe connection between them |
| `app-folder.js` | Where the folder `data` is, on Windows and on Linux |
| `data-store.js` | Saving, backups, import, renaming and moving |
| `index.html`, `style.css` | Layout and themes |
| `renderer.js`, `library.js`, `state.js` | Library and start of the app |
| `viewer.js`, `progress.js` | Open recipe, and returning to the same place |
| `cook-mode.js`, `timer.js`, `recipe-text.js`, `recipe-parts.js` | Start cooking, timers, finding steps and the names of the parts |
| `cookbook.js`, `cookbook-editor.js`, `cookbook-source.js`, `cookbook-text.js` | Your own cookbook: sections, marking, reading recipes and order |
| `cookbook-shelf.js`, `cookbook-extras.js`, `cookbook-tables.js`, `cookbook-servings.js`, `cookbook-index.js`, `cookbook-marks.js` | Several cookbooks and drafts, the dedication, the recipe tables, other servings, the index and marking its words |
| `cookbook-view.js` | An open recipe of the library in the layout of the cookbook, and printing that page |
| `cookbook-maker.js`, `cookbook-pages.js`, `vendor/cookbook-fonts` | Making the PDF and the EPUB |
| `tags.js`, `tag-manager.js`, `tag-suggest.js` | Tags of a recipe, the Tag Manager and suggested tags |
| `menus.js` | The menus in the bar of an open recipe |
| `scale-view.js` | Half, double or triple an open recipe, US or metric measures |
| `recipe-units.js` | Converting the amounts, temperatures and sizes in a recipe |
| `table-view.js`, `recipe-table.js` | The recipe table: reading the steps, correcting and printing |
| `print.js` | The sheet to print or save as a PDF |
| `own-editor.js`, `own-recipe.js` | "Write a recipe": the form, and the page it saves |
| `cover-art.js` | Covers drawn from the name of a recipe |
| `ingredients.js`, `shopping.js`, `shopping-sum.js`, `shopping-parts.js` | Finding ingredients, the shopping list, adding up amounts and combining the parts of a recipe |
| `recipe-search.js`, `search-index.js` | Searching inside recipes, and "Cook with..." |
| `books.js`, `book-index.js`, `book-recipes.js` | Contents of cookbooks and details of their recipes |
| `pdf-reader.js`, `vendor/pdfjs` | Opening PDFs with PDF.js |
| `convert.js`, `epub.js`, `join-pdf.js` | PDF copies of e-books and Word documents |
| `web-saver.js`, `extension` | Clean copies of web pages, and the browser extension |
| `firefox`, `inbox.js` | What is different in the Firefox extension, and moving its recipes into the recipe folder |
| `links.js`, `web-links.js` | Saved links and videos |
| `page-notes.js` | Highlights and pinned notes |
| `ocr.js` | Text recognition for photos and scans (Windows only) |
| `vendor` | docx-preview, JSZip and pdf-lib with their licenses |
| `splash/portable.nsi`, `splash/use-splash.js` | Only for Windows: start window and unpacking of `KitchenKeeper_Portable.exe`, based on the script of electron-builder (MIT) |
| `splash-window.js` | The start window |
| `splash/splash.html`, `splash/draw.js` | Design of the start window. After a change, run `npx electron splash/draw.js` to redraw the pictures |
| `tests` | Automated tests |

## License
KitchenKeeper was created by Marcel Gaida. © 2026 Marcel Gaida.

Designed and directed by Marcel Gaida, with code written with the help of AI: Google Antigravity for the versions before 1.3.0, and Perplexity from 1.3.0 on.

It is licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it for noncommercial purposes if you give credit to Marcel Gaida. The full text is in [LICENSE](LICENSE).

Electron, PDF.js and the libraries in the `vendor` folder are separate projects and keep their own licenses.
