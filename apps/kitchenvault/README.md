# Kitchen Vault for Chrome, Edge and Firefox

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-4285F4?style=flat-square&logo=google-chrome&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![Edge Extension](https://img.shields.io/badge/Edge-Extension-0078D7?style=flat-square)
![Firefox Add-on](https://img.shields.io/badge/Firefox-Add--on-FF7139?style=flat-square&logo=firefox-browser&logoColor=white)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-brightgreen?style=flat-square)

A local cooking recipe organizer with a premium, gourmet interface. Built entirely with vanilla JavaScript, CSS, and HTML (Manifest V3).

## Screenshots

<div align="center">
  <img src="Screenshots/Cream_Teal_kitchen-vault-20260605-212812.png" width="48%" alt="Cream Teal Theme">
  <img src="Screenshots/Graphite_Amber_kitchen-vault-20260605-213157.png" width="48%" alt="Graphite Amber Theme">
  <img src="Screenshots/Solarized_kitchen-vault-20260605-213304.png" width="48%" alt="Solarized Dark Theme">
  <img src="Screenshots/Recipe_View_kitchen-vault-20260605-213510.png" width="48%" alt="Recipe Viewer">
  <img src="Screenshots/Settings_Panel_kitchen-vault-20260605-213407.png" width="48%" alt="Settings Panel">
  <img src="Screenshots/right-click feature_KitchenVault.png" width="48%" alt="Native Context Menus">
</div>

## Features
- **Local File System Access**: Browse your local folders directly from the extension (requires choosing a folder on first load).
- **Web Clipper**: Save recipes directly from the web into your local Kitchen Vault folder using the extension's popup context menu.
- **Shopping List**: Build a dedicated shopping list for each recipe, and easily export it to Google Keep or send it directly via email (with the recipe name and page number automatically attached).
- **Annotations & Bookmarking**: Add text annotations to your recipes, save your scroll position, or bookmark PDF pages so you can pick up exactly where you left off.
- **Smart Cooking Tools**: Includes a built-in cooking timer, a unit converter for quick math while cooking, and a high-altitude baking adjuster.
- **Auto-Backup**: Your metadata, tags, and ratings are automatically backed up to a `.kv/kitchenvault_backup.json` file in your vault so you never lose your data.
- **Native Host Integration**: Easily open local files directly in your operating system's native File Explorer using the "Show in Folder" helper!
- **PDF & Image Viewer**: Built-in viewer with PDF.js rendering and unified zooming. PDFs open again at the page where you stopped.
- **Contents**: Books with many recipes show a clickable list of their contents.
- **Tagging & Rating**: Organize your recipes with custom tags and 1-5 star ratings.
- **Search & Filter**: Find recipes instantly by name, path, or tag.
- **Custom Themes**: Switch effortlessly between three custom-designed themes: **Cream Teal** (Light), **Graphite Amber** (Dark), and **Solarized Dark**.

## The "Show in Folder" Native Helper

This works in Chrome and Edge.

Because web browsers run in a secure sandbox, extensions cannot natively tell your operating system to open a file in Windows Explorer or Mac Finder. To solve this, Kitchen Vault optionally uses a tiny **Native Messaging Host** (written in Go) that acts as a secure bridge between the extension and your computer.

**How it works:**
1. When you enable the feature in Settings, the extension downloads the correct executable for your OS (Mac/Windows/Linux) directly from the official GitHub releases.
2. The executable is safely stored inside the hidden `.kv` folder within your selected Recipe Vault.
3. You run a one-time script to register the helper with your browser.
4. When you click "Show in Folder", the extension sends a message to the helper, which simply executes the standard file manager open command (like `explorer.exe /select, path`).

**Security & Privacy:**
- The helper does **not** connect to the internet after the initial download.
- It does **not** run in the background; it only executes for a fraction of a second when you click the button.
- It does **not** require administrator privileges.
- You can uninstall it cleanly at any time by toggling the setting off.

## Installation Instructions

### Step 1: Download
| Browser | Download |
| --- | --- |
| Google Chrome (121 or newer) | [KitchenVault_v1.2.0_Chrome.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/kitchenvault/KitchenVault_v1.2.0_Chrome.zip) |
| Microsoft Edge (121 or newer) | [KitchenVault_v1.2.0_Edge.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/kitchenvault/KitchenVault_v1.2.0_Edge.zip) |
| Firefox (140 or newer) | [KitchenVault_v1.2.0_Firefox.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/kitchenvault/KitchenVault_v1.2.0_Firefox.zip) |

### Step 2: Install

Follow the steps for your browser: [Chrome](#google-chrome), [Edge](#microsoft-edge) or [Firefox](#firefox).

#### Google Chrome
1. Extract `KitchenVault_v1.2.0_Chrome.zip` to a folder you want to keep. Chrome runs Kitchen Vault from there, so do not move or delete it later.
2. Type `chrome://extensions` in the address bar and press Enter.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the extracted folder, the one with `manifest.json` in it.
5. Click the puzzle piece next to the address bar and pin Kitchen Vault.

#### Microsoft Edge
1. Download `KitchenVault_v1.2.0_Edge.zip`.
2. Right-click the zip, choose **Extract All** and pick a folder you want to keep, for example in your Documents. Edge runs Kitchen Vault from there, so do not move or delete it later.
3. Type `edge://extensions` in the address bar and press Enter. You can also open the **...** menu, then **Extensions** and **Manage extensions**.
4. Turn on **Developer mode**.
5. Click **Load unpacked**.
6. Open the extracted folder, the one with `manifest.json` in it, and click **Select Folder**.
7. Kitchen Vault is now in the list. Click the **Extensions** button (puzzle piece) next to the address bar and click **Show in toolbar** (the eye icon) next to Kitchen Vault.
8. Click the Kitchen Vault icon, then **Select Your Recipe Folder**. Allow Edge to view and save files when it asks.

Kitchen Vault stays installed when you close Edge. Edge may remind you that an extension in developer mode is running. Keep it turned on.

If Edge says that the manifest file is missing, you selected the wrong folder. Open the folder until you see `manifest.json`, then select that one.

#### Firefox
1. Download `KitchenVault_v1.2.0_Firefox.zip`. Do not extract it.
2. Type `about:debugging` in the address bar and press Enter.
3. Click **This Firefox** on the left.
4. Click **Load Temporary Add-on**.
5. Select `KitchenVault_v1.2.0_Firefox.zip` and click **Open**. Kitchen Vault now appears under **Temporary Extensions**.
6. Click the **Extensions** button (puzzle piece) next to the address bar. To keep the icon in view, click the gear (or the three dots) next to Kitchen Vault and choose **Pin to Toolbar**.
7. Click the Kitchen Vault icon, then **Select Your Recipe Folder**, and choose your folder.
8. Firefox asks whether you want to upload the files. Confirm it. Nothing is sent anywhere, the files stay on your computer.

**Each time you restart Firefox**, repeat steps 2 to 5 and choose your folder again. Kitchen Vault is not signed by Mozilla yet, so Firefox removes it when it closes. Your tags, ratings and bookmarks are still there when you add it again. Keep the zip file, so you do not have to download it each time.

If Firefox says that the add-on could not be installed because it is not verified, you opened the zip from the add-ons page or dragged it into the window. Use `about:debugging` instead.

### Update from an older version
1. Export your data in **Settings** first, so you have a copy.
2. Chrome and Edge: extract the new zip into the same folder as before and replace the files. Then click the reload button of Kitchen Vault on the extensions page. Do not remove the extension, because that deletes its data in the browser.
3. Firefox: load the new zip with **Load Temporary Add-on**.

### What is different in Firefox
Firefox lets extensions read a folder, but not write to it.
- You choose your folder each time you open Kitchen Vault. Firefox calls this an upload, but your files stay on your computer.
- New recipes are saved to your downloads. Move them into your recipe folder yourself.
- **Show in Folder** is not available, and recipes cannot be deleted from the extension.
- There is no automatic backup in your folder. Export your data in **Settings** to have a copy.

## Usage
1. **Click the Kitchen Vault icon** in your toolbar to open the application in a new browser tab.
2. **Select your Recipe Folder**: On your first launch, click "Select Your Recipe Folder" and choose the root folder on your computer where you store your PDF and Image recipes. 
3. **Approve permissions**: Chrome and Edge ask if you want to let the extension view files in the folder. Allow it. After a restart, the browser may ask you to reconnect the folder. In Firefox, choose the folder again.
4. **Browse & View**: Click on any file to open the slide-in viewer. 
5. **Tag & Rate**: Use the header in the viewer to set ratings and add tags.
6. **Settings**: Click the gear icon in the top right to customize your interface theme, grid density, or configure the "Show in Folder" native helper.

## Data Privacy
Everything is stored locally on your device in `chrome.storage.local`. No data is ever sent to any external server. You can export your tags, ratings, and bookmarks as a JSON file from the Settings panel.

## License
Kitchen Vault was created by Marcel Gaida. © 2026 Marcel Gaida.

It is licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it for noncommercial purposes if you give credit to Marcel Gaida. The full text is in [LICENSE](LICENSE).

PDF.js is a separate project and keeps its own license (Apache 2.0).
