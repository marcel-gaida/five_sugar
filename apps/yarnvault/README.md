# Yarn Vault for Chrome, Edge and Firefox

A local crochet pattern organizer with a warm, cozy interface. Built entirely with vanilla JavaScript, CSS, and HTML (Manifest V3).

## Features
- **Local File System Access**: Browse your local folders directly from the extension (requires choosing a folder on first load).
- **PDF & Image Viewer**: Built-in viewer with PDF.js rendering and image zooming. PDFs open again at the page where you stopped.
- **Contents**: Books with many patterns show a clickable list of their contents.
- **Tagging & Rating**: Organize your patterns with custom tags and 1-5 star ratings.
- **Bookmarking**: Save your spot (page number for PDFs, scroll position for images) so you can pick up exactly where you left off.
- **Row Counter**: Keep track of your row or round progress directly within the pattern viewer.
- **Search & Filter**: Find patterns instantly by name, path, or tag.
- **Themes**: Switch between Light Mode (Cream Teal), Dark Mode (Graphite Amber), and Solarized Dark themes to suit your preference.

## Installation Instructions

### Step 1: Download
| Browser | Download |
| --- | --- |
| Google Chrome (121 or newer) | [YarnVault_v1.1.0_Chrome.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/yarnvault/YarnVault_v1.1.0_Chrome.zip) |
| Microsoft Edge (121 or newer) | [YarnVault_v1.1.0_Edge.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/yarnvault/YarnVault_v1.1.0_Edge.zip) |
| Firefox (140 or newer) | [YarnVault_v1.1.0_Firefox.zip](https://github.com/marcel-gaida/five_sugar/raw/main/apps/yarnvault/YarnVault_v1.1.0_Firefox.zip) |

### Step 2: Install

Follow the steps for your browser: [Chrome](#google-chrome), [Edge](#microsoft-edge) or [Firefox](#firefox).

#### Google Chrome
1. Extract `YarnVault_v1.1.0_Chrome.zip` to a folder you want to keep. Chrome runs Yarn Vault from there, so do not move or delete it later.
2. Type `chrome://extensions` in the address bar and press Enter.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the extracted folder, the one with `manifest.json` in it.
5. Click the puzzle piece next to the address bar and pin Yarn Vault.

#### Microsoft Edge
1. Download `YarnVault_v1.1.0_Edge.zip`.
2. Right-click the zip, choose **Extract All** and pick a folder you want to keep, for example in your Documents. Edge runs Yarn Vault from there, so do not move or delete it later.
3. Type `edge://extensions` in the address bar and press Enter. You can also open the **...** menu, then **Extensions** and **Manage extensions**.
4. Turn on **Developer mode**.
5. Click **Load unpacked**.
6. Open the extracted folder, the one with `manifest.json` in it, and click **Select Folder**.
7. Yarn Vault is now in the list. Click the **Extensions** button (puzzle piece) next to the address bar and click **Show in toolbar** (the eye icon) next to Yarn Vault.
8. Click the Yarn Vault icon, then **Select Your Pattern Folder**. Allow Edge to view and save files when it asks.

Yarn Vault stays installed when you close Edge. Edge may remind you that an extension in developer mode is running. Keep it turned on.

If Edge says that the manifest file is missing, you selected the wrong folder. Open the folder until you see `manifest.json`, then select that one.

#### Firefox
1. Download `YarnVault_v1.1.0_Firefox.zip`. Do not extract it.
2. Type `about:debugging` in the address bar and press Enter.
3. Click **This Firefox** on the left.
4. Click **Load Temporary Add-on**.
5. Select `YarnVault_v1.1.0_Firefox.zip` and click **Open**. Yarn Vault now appears under **Temporary Extensions**.
6. Click the **Extensions** button (puzzle piece) next to the address bar. To keep the icon in view, click the gear (or the three dots) next to Yarn Vault and choose **Pin to Toolbar**.
7. Click the Yarn Vault icon, then **Select Your Pattern Folder**, and choose your folder.
8. Firefox asks whether you want to upload the files. Confirm it. Nothing is sent anywhere, the files stay on your computer.

**Each time you restart Firefox**, repeat steps 2 to 5 and choose your folder again. Yarn Vault is not signed by Mozilla yet, so Firefox removes it when it closes. Your tags, ratings and bookmarks are still there when you add it again. Keep the zip file, so you do not have to download it each time.

If Firefox says that the add-on could not be installed because it is not verified, you opened the zip from the add-ons page or dragged it into the window. Use `about:debugging` instead.

### Update from an older version
1. Export your data in **Settings** first, so you have a copy.
2. Chrome and Edge: extract the new zip into the same folder as before and replace the files. Then click the reload button of Yarn Vault on the extensions page. Do not remove the extension, because that deletes its data in the browser.
3. Firefox: load the new zip with **Load Temporary Add-on**.

### What is different in Firefox
Firefox lets extensions read a folder, but not write to it.
- You choose your folder each time you open Yarn Vault. Firefox calls this an upload, but your files stay on your computer.
- There is no automatic backup in your folder. Export your data in **Settings** to have a copy.

## Usage
1. **Click the Yarn Vault icon** in your toolbar to open the application in a new browser tab.
2. **Select your Pattern Folder**: On your first launch, click "Select Your Pattern Folder" and choose the root folder on your computer where you store your PDF and Image patterns. 
3. **Approve permissions**: Chrome and Edge ask if you want to let the extension view files in the folder. Allow it. After a restart, the browser may ask you to reconnect the folder. In Firefox, choose the folder again.
4. **Browse & View**: Click on any file to open the slide-in viewer. 
5. **Tag & Rate**: Use the header in the viewer to set ratings and add tags.
6. **Settings**: Click the gear icon in the top right to customize the grid density, show file extensions, or export/import your metadata.

## Data Privacy
Everything is stored locally on your device in `chrome.storage.local`. No data is ever sent to any external server. You can export your tags, ratings, and bookmarks as a JSON file from the Settings panel.

## Technical Structure
The extension is built natively using web technologies, without heavy frameworks or build steps.
- **`manifest.json`**: The Chrome Extension Manifest (V3). It defines extension metadata, permissions (`storage`, `sidePanel`), and registers the background worker and icons.
- **`background.js`**: The service worker. It listens for the user clicking the extension icon in the toolbar and opens `popup.html` in a new browser tab.
- **`popup.html`**: The main HTML structure for the application, defining the layout for the grid, the settings panel, and the slide-in file viewer.
- **`popup.js`**: The core application logic. It manages state, uses the File System Access API to read local files, processes searches/filters, interacts with `chrome.storage.local` for metadata, and manages the custom PDF/Image viewer interface.
- **`contents.js`**: The clickable contents list for books.
- **`folder-access.js`**: Folder access for Firefox, which has no folder picker for extensions. It does nothing in Chrome and Edge.
- **`style.css`**: Vanilla CSS providing all styling, including responsive grid layout, light/dark themes using CSS variables, and viewer animations.
- **`pdf.min.js` & `pdf.worker.min.js`**: PDF.js libraries used to natively render PDF pages to a canvas within the application.
- **`generate_icons.py` & `icons/`**: A utility Python script that generates the required extension icon sizes based on a source design, placing them in the `icons` directory.

## Windows Desktop App
If you are on Windows, I have also created a standalone desktop version called [Yarny](https://github.com/marcel-gaida/five_sugar/releases/tag/Yarnyv1.17.0). It is a portable application; no installation is required, and it offers enhanced organizational features directly within the app.

## License
Yarn Vault was created by Marcel Gaida. © 2026 Marcel Gaida.

It is licensed under [Creative Commons Attribution-NonCommercial 4.0 International (CC BY-NC 4.0)](https://creativecommons.org/licenses/by-nc/4.0/). You may share and adapt it for noncommercial purposes if you give credit to Marcel Gaida. The full text is in [LICENSE](LICENSE).

PDF.js is a separate project and keeps its own license (Apache 2.0).
