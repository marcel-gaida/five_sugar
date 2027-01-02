# How to use KitchenKeeper

KitchenKeeper shows the recipes you already have on your computer, helps you cook from them, and turns your favorites into a cookbook. This guide goes from the first start to your own cookbook. You can read it in any order.

Recipe names, covers and pages in the pictures are blurred on purpose. The tomato soup was written for this guide.

- [Start](#start)
- [Find your way around](#find-your-way-around)
- [Open a recipe](#open-a-recipe)
- [Cook](#cook)
- [Change the amounts](#change-the-amounts)
- [Make a shopping list](#make-a-shopping-list)
- [Save a recipe from the web](#save-a-recipe-from-the-web)
- [Write your own recipe](#write-your-own-recipe)
- [Use the books you own](#use-the-books-you-own)
- [Make your own cookbook](#make-your-own-cookbook)
- [Recipe tables](#recipe-tables)
- [Backups and moving to another computer](#backups-and-moving-to-another-computer)
- [If something does not work](#if-something-does-not-work)

## Start

You need a 64-bit Intel or AMD computer with Linux. For Windows, see [KitchenKeeper for Windows](../../kitchenkeeper).

1. Build `KitchenKeeper_Linux.AppImage` as described in the [README](../README.md#build-and-start).
2. Put it in a folder of its own, for example `Documents/KitchenKeeper`.
3. Double-click it. The first start can take a few seconds.
4. If it does not start, right-click it, open **Properties** and turn on **Executable as Program**. The name differs between systems. You can also run `chmod +x KitchenKeeper_Linux.AppImage` in that folder.
5. Choose the folder with your recipes. Its subfolders are included.

KitchenKeeper can open PDF files, e-books (.epub), Word documents (.docx), pictures and saved web pages.

It makes a folder called `data` next to the program. Your tags, stars, notes and cookbooks are in there, so always keep the two together.

The pictures in this guide show the Windows version, which looks the same. Text in photos and scanned pages can't be read on Linux.

## Find your way around

![The library with folders on the left, the Continue cooking row and recipe cards](screenshots/library.png)

- **Folders** are on the left. Click one to see only its recipes.
- **Search** is at the top. It looks in names, folders, tags and ingredients, and in the recipes inside your books.
- **Filters** below it show only one file type, rating, tag, or for example **Want to cook**.
- **Continue cooking** has the last three recipes you opened.
- **Cook with...** asks which ingredients you have and shows the recipes that use most of them.
- **Surprise me** picks a recipe for you.

### Stars and tags

Click the stars on a card to rate a recipe. To add a tag, open the recipe and click **Add tag**. To tag several recipes at once, select their cards first.

The **Tag Manager** at the top right renames, colors, merges and deletes tags. It can also suggest tags for your library.

![The Tag Manager with a list of colored tags](screenshots/tag-manager.png)

## Open a recipe

Click a card. The recipe opens on the right.

- **Minus** and **plus** change the size. The button with the two arrows makes the recipe as wide as the window.
- **File** prints, renames or deletes the recipe, or sets another cover. A deleted file goes to the trash.
- **Mark** highlights text, pins a note, or saves that you cooked it, with a photo and a note for next time. Your recipe file is never changed by this.
- **Tools** converts cups and spoons to grams, and helps with baking at high altitude.
- **Add Bookmark** at the bottom keeps a page or a place. All bookmarks are in the **Bookmarks** tab on the left.

## Cook

![Start cooking with the ingredients on the left and the current step in large text](screenshots/cooking.png)

1. Open a recipe and click **Start cooking** at the bottom.
2. Tick the ingredients on the left when you have them ready.
3. Click **Next step**, or use the arrow keys. The screen stays on.
4. Click a time in a step, such as "35 minutes", to start a timer. **New timer** starts one with any time. Several can run at once.
5. Click **Back to recipe** when you are done. Running timers go on.

When you have cooked it, choose **Mark > Cooked**. The next time you open the recipe, your note is there.

## Change the amounts

![A recipe with double amounts and metric measures in brackets](screenshots/scale-metric.png)

This works for recipes you wrote in KitchenKeeper and recipes in your cookbooks, because their ingredients are known.

- **Half**, **Double** and **Triple** change the ingredients. You can also type how much you want to make.
- **US** and **Metric** show the other measures in brackets, such as "2 cups (240g) flour". Temperatures are converted too. Spoons stay as they are.
- **As written** goes back to the original.

Only the ingredients and the yield are multiplied. Times, pan sizes and amounts inside the steps stay as written, so check them before you cook.

For every other recipe, **Start cooking** has the same buttons for the ingredients.

## Make a shopping list

![The shopping list with the ingredients of a recipe](screenshots/shopping-list.png)

1. Open a recipe and choose **Tools > Shopping list**. In **Start cooking**, you can click **Add to shopping list** instead.
2. Click **Load ingredients from recipe**, untick what you have at home, and add the rest.
3. Click the bag at the top of the library to see one list for all recipes, sorted by recipe or by ingredient.
4. Copy, export or email the list to take it with you.

## Save a recipe from the web

1. Click **Add from URL** and paste the web address.
2. Click **Continue** and check the name and the folder.
3. Click **Save**.

![A saved web page with a link to its source at the top](screenshots/web-recipe.png)

The saved page works without internet. Ads, pop-ups and scripts are left out, and "Jump to recipe" still works. The line at the top always names the website it came from.

**Instagram and YouTube:** KitchenKeeper reads the recipe from the description. Check the ingredients and instructions before you save. If the post is private, paste its text yourself. Videos are not saved, so they need the internet.

**Save as link** keeps only the address and opens the live page.

### If a website does not let KitchenKeeper read the recipe

The optional browser extension saves the page that is open in your browser.

1. In KitchenKeeper, open **Settings**, choose **Recipes** and click **Set Up Browser Companion**.
2. In Chrome, Edge or Comet, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the folder `companion\extension`.
3. Right-click a recipe page and choose **Send to KitchenKeeper**.

The steps for Firefox are in the [README](../README.md#browser-extension-optional).

## Write your own recipe

![Writing a recipe with the finished page next to the form](screenshots/write-recipe.png)

1. Click **Write a recipe** at the top.
2. Fill in the name, ingredients and instructions, one per line. A line that ends with a colon, such as "Frosting:", becomes a heading.
3. Use your own picture as the cover, or let KitchenKeeper draw one. **Another look** changes it.
4. Enter an author or a source. One of them is required, so that it is always clear where a recipe comes from.
5. Click **Save recipe**.

To change it later, open it and choose **File > Edit Recipe**.

## Use the books you own

![A cookbook with its list of recipes next to the page](screenshots/book-contents.png)

A book with a table of contents opens with a clickable list of its recipes. Each recipe in it can have its own stars, tags and note.

- A short file without a list: open **Contents** and click **Look for recipes**.
- A recipe is missing: open its page and click **Add this page**.

Copy-protected e-books and Kindle files can't be opened.

## Make your own cookbook

![Your own cookbook with sections on the left and its recipes](screenshots/cookbook.png)

**1. Collect.** Open a recipe and click **Cookbook** at the bottom. For a recipe out of a book, go to its page first.

**2. Check.** KitchenKeeper reads the recipe and shows what it found next to the original. If something is missing, mark the lines in the original and click what they are, for example **Ingredients**. Every recipe needs an author or a source. Then click **Save and close**.

**3. Arrange.** Open **My cookbooks** at the top right. Add sections such as "Dessert", then drag the recipes onto them.

**4. Add extras.** Under **Extra pages** you can turn on a dedication, recipe tables and an index.

**5. Preview.** Here you choose the page size, and whether US or metric measures are added in brackets.

![The preview of the cookbook with its cover](screenshots/cookbook-preview.png)

**6. Export.** Save it as a PDF to print, or as an EPUB for an e-reader. A small window asks whether you would like to buy me a coffee. You can save either way.

You can work on several cookbooks. **Cookbooks** on the left lists them, and **Duplicate** makes a copy, for example to change it into a gift.

A cookbook made from other people's recipes is for your own use. Ask the authors before you share or sell it.

## Recipe tables

![A recipe as one table that is read from left to right](screenshots/recipe-table.png)

**Recipe table** above a recipe shows all of it in one table. The ingredients are on the left, and each box to the right is a step for everything beside it.

The table is made by simple rules and can be wrong. **Please compare it with the recipe before you cook or print it.** Click a box to correct it.

Tables are off in your cookbooks unless you turn them on.

## Backups and moving to another computer

- KitchenKeeper makes a backup on each day you change something. Choose the folder in **Settings**, under **Backup and data**.
- **Export** in the same place saves your tags, notes and photos of your dishes in one file. **Import** brings them back.
- Your recipe files are not part of a backup. Copy your recipe folder yourself.

**To move to another computer:** close KitchenKeeper, copy `KitchenKeeper_Linux.AppImage`, its `data` folder and your recipe folder, then start it there and choose the recipe folder.

**To move between Windows and Linux:** use **Export** on the old computer and **Import** on the new one, then choose the recipe folder. KitchenKeeper offers to reconnect your tags, stars and notes. Click **Review**.

**To update:** run `git pull`, build it again, close KitchenKeeper and put the new `KitchenKeeper_Linux.AppImage` in the same folder as the old one. Keep the `data` folder next to it.

## If something does not work

| What you see | What to do |
| --- | --- |
| A new file is not in the library | Open **Settings**, choose **Library** and click **Scan** |
| Tags are gone after you renamed files outside KitchenKeeper | KitchenKeeper offers to reconnect them. Click **Review** |
| "No ingredients were found on the page" | Use the browser extension, or write the recipe yourself |
| **Cookbook** and **Recipe table** are grey | The recipe is not prepared yet. Click one of them and choose **Prepare it now** |
| The Linux file does not open | Check that it may run as a program. If it still does not open, start it with `./KitchenKeeper_Linux.AppImage --appimage-extract-and-run` |

Found a bug? Please [open an issue](https://github.com/marcel-gaida/five_sugar/issues).
