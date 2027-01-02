/**
 * KitchenKeeper: starting the app and connecting its buttons. Loaded last.
 */

document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('trash-name').textContent = TRASH;
    const btnToggleExpand = document.getElementById('btn-toggle-expand');
    if (btnToggleExpand) {
        btnToggleExpand.addEventListener('click', () => {
            const viewerPanel = document.getElementById('viewer-panel');
            if (viewerPanel) {
                viewerPanel.classList.toggle('expanded');
                const expandIcon = btnToggleExpand.querySelector('.icon-expand');
                const compressIcon = btnToggleExpand.querySelector('.icon-compress');
                if (expandIcon) expandIcon.classList.toggle('hidden');
                if (compressIcon) compressIcon.classList.toggle('hidden');
            }
        });
    }

    // --- Global Handlers ---
    const elBtnSelectFolder = document.getElementById('btn-select-folder');
    if (elBtnSelectFolder) elBtnSelectFolder.addEventListener('click', selectFolder);
    const elBtnReconnectFolder = document.getElementById('btn-reconnect-folder');
    if (elBtnReconnectFolder) elBtnReconnectFolder.addEventListener('click', reconnectFolder);
    const elBtnChangeFolder = document.getElementById('btn-change-folder');
    if (elBtnChangeFolder) elBtnChangeFolder.addEventListener('click', selectFolder);

    // --- Web Clipper Panel Handlers ---
    const elBtnAddUrl = document.getElementById('btn-add-url');
    if (elBtnAddUrl) elBtnAddUrl.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('hidden'); ov.classList.add('visible'); }
        document.getElementById('add-url-panel').classList.add('open');

        const folderSelect = document.getElementById('recipe-folder-select');
        folderSelect.value = state.settings.defaultWebRecipePath || '';
        if (folderSelect.selectedIndex < 0) folderSelect.value = ''; // the folder is gone
        showSaveFolder();

        setTimeout(() => document.getElementById('recipe-url-input').select(), 300);
    });

    const elBtnCloseAddUrl = document.getElementById('btn-close-add-url');
    if (elBtnCloseAddUrl) elBtnCloseAddUrl.addEventListener('click', closeAddUrlPanel);

    // The chosen folder is used the next time too.
    document.getElementById('recipe-folder-select').addEventListener('change', (e) => {
        state.settings.defaultWebRecipePath = document.getElementById('setting-default-folder').value = e.target.value;
        saveSettings();
        showSaveFolder();
    });

    const elSettingDefaultFolder = document.getElementById('setting-default-folder');
    if (elSettingDefaultFolder) elSettingDefaultFolder.addEventListener('change', (e) => {
        state.settings.defaultWebRecipePath = e.target.value;
        saveSettings();

        const folderSelect = document.getElementById('recipe-folder-select');
        if (folderSelect) folderSelect.value = e.target.value;
    });

    // Indexing Prompt Handlers
    const elBtnPromptYes = document.getElementById('btn-prompt-yes');
    if (elBtnPromptYes) elBtnPromptYes.addEventListener('click', () => {
        state.settings.firstLoadCompleted = true;
        saveSettings();
        document.getElementById('indexing-prompt').classList.add('hidden');
        processQueue();
    });

    const elBtnPromptNo = document.getElementById('btn-prompt-no');

    if (elBtnPromptNo) elBtnPromptNo.addEventListener('click', () => {
        state.settings.firstLoadCompleted = true;
        saveSettings();
        document.getElementById('indexing-prompt').classList.add('hidden');
    });

    // Indexing Banner Handlers
    const elBtnIndexingStop = document.getElementById('btn-indexing-stop');
    if (elBtnIndexingStop) elBtnIndexingStop.addEventListener('click', () => {
        indexingCancelled = true;
        document.getElementById('btn-indexing-stop').classList.add('hidden');
        document.getElementById('btn-indexing-resume').classList.remove('hidden');
        document.getElementById('btn-indexing-dismiss').classList.remove('hidden');
    });

    const elBtnIndexingResume = document.getElementById('btn-indexing-resume');

    if (elBtnIndexingResume) elBtnIndexingResume.addEventListener('click', () => {
        indexingCancelled = false;
        document.getElementById('btn-indexing-stop').classList.remove('hidden');
        document.getElementById('btn-indexing-resume').classList.add('hidden');
        document.getElementById('btn-indexing-dismiss').classList.add('hidden');
        processQueue();
    });

    const elBtnIndexingDismiss = document.getElementById('btn-indexing-dismiss');

    if (elBtnIndexingDismiss) elBtnIndexingDismiss.addEventListener('click', () => {
        document.getElementById('indexing-banner').classList.add('hidden');
    });

    document.querySelectorAll('.theme-select-control').forEach(el => {
        el.addEventListener('change', function () {
            applyTheme(this.value);
            saveSettings();
        });
    });

    const btnGrid = document.getElementById('btn-view-grid');
    const btnList = document.getElementById('btn-view-list');
    if (btnGrid) btnGrid.addEventListener('click', () => setViewMode('grid'));
    if (btnList) btnList.addEventListener('click', () => setViewMode('list'));

    const sizeSlider = document.getElementById('card-size-slider');
    if (sizeSlider) {
        sizeSlider.addEventListener('input', e => {
            const val = e.target.value;
            document.documentElement.style.setProperty('--card-size', `${val}px`);
            state.settings.cardSize = parseInt(val, 10);
            saveSettings();

            const min = parseInt(e.target.min) || 100;
            const max = parseInt(e.target.max) || 400;
            const pct = ((val - min) / (max - min)) * 100;
            e.target.style.setProperty('--slider-pct', `${pct}%`);
        });
    }

    // Search
    let searchTimeout;
    const elSearchInput = document.getElementById('search-input');
    if (elSearchInput) elSearchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            renderGrid();
        }, 200);
    });

    const elBtnClearSearch = document.getElementById('btn-clear-search');

    if (elBtnClearSearch) elBtnClearSearch.addEventListener('click', () => {
        document.getElementById('search-input').value = '';
        state.searchQuery = '';
        renderGrid();
    });

    // Filters
    const elFilterType = document.getElementById('filter-type');
    if (elFilterType) elFilterType.addEventListener('change', (e) => {
        state.filters.type = e.target.value;
        renderGrid();
    });
    const elFilterRating = document.getElementById('filter-rating');
    if (elFilterRating) elFilterRating.addEventListener('change', (e) => {
        state.filters.rating = e.target.value;
        renderGrid();
    });
    const elSortBy = document.getElementById('sort-by');
    if (elSortBy) elSortBy.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        renderGrid();
    });

    // New Folder Modal
    const btnNewFolder = document.getElementById('btn-new-folder');
    const modalNewFolder = document.getElementById('modal-new-folder');
    const btnCancelNewFolder = document.getElementById('btn-cancel-new-folder');
    const btnConfirmNewFolder = document.getElementById('btn-confirm-new-folder');
    const inputNewFolder = document.getElementById('new-folder-input');

    if (btnNewFolder) btnNewFolder.addEventListener('click', () => {
        if (modalNewFolder) {
            modalNewFolder.classList.remove('hidden');
            if (inputNewFolder) {
                inputNewFolder.value = '';
                inputNewFolder.focus();
            }
        }
    });

    if (btnCancelNewFolder) btnCancelNewFolder.addEventListener('click', () => {
        if (modalNewFolder) modalNewFolder.classList.add('hidden');
    });

    if (btnConfirmNewFolder) btnConfirmNewFolder.addEventListener('click', async () => {
        if (!inputNewFolder || !inputNewFolder.value.trim()) return;
        // Create it inside the currently selected folder
        const res = await window.kvAPI.createFolder(state.currentPath, inputNewFolder.value);
        if (!res.success) {
            alert(res.error);
            return;
        }
        if (modalNewFolder) modalNewFolder.classList.add('hidden');
        await scanDirectory(); // Re-scan to show the new folder
    });

    // Rename Modal
    const btnRenameRecipe = document.getElementById('btn-rename-recipe');
    const modalRename = document.getElementById('modal-rename');
    const btnCancelRename = document.getElementById('btn-cancel-rename');
    const btnConfirmRename = document.getElementById('btn-confirm-rename');

    if (btnRenameRecipe) btnRenameRecipe.addEventListener('click', () => {
        if (state.viewer.activeFile) openRename({ path: state.viewer.activeFile.path, name: state.viewer.activeFile.name });
    });

    if (btnCancelRename) btnCancelRename.addEventListener('click', () => {
        if (modalRename) modalRename.classList.add('hidden');
    });

    if (btnConfirmRename) btnConfirmRename.addEventListener('click', confirmRename);

    // Viewer Overlay
    const elPanelOverlay = document.getElementById('panel-overlay');
    if (elPanelOverlay) elPanelOverlay.addEventListener('click', () => {
        closeViewer();
        document.getElementById('add-url-panel').classList.remove('open');
        document.getElementById('annotations-panel').classList.remove('open');
        elPanelOverlay.classList.remove('visible');
        elPanelOverlay.classList.add('hidden');
    });

    // Viewer actions
    const elBtnCloseViewer = document.getElementById('btn-close-viewer');
    if (elBtnCloseViewer) elBtnCloseViewer.addEventListener('click', closeViewer);

    // Annotations panel close
    const btnCloseAnnotations = document.getElementById('btn-close-annotations');
    if (btnCloseAnnotations) {
        btnCloseAnnotations.addEventListener('click', () => {
            document.getElementById('annotations-panel').classList.remove('open');
        });
    }

    // Annotations panel toggle
    const btnAddAnnotation = document.getElementById('btn-add-annotation');
    if (btnAddAnnotation) {
        btnAddAnnotation.onclick = () => {
            document.getElementById('annotations-panel').classList.toggle('open');
            renderAnnotationPanel();
        };
    }

    // Annotation text input auto-saving
    const annTextInput = document.getElementById('annotation-text-input');
    if (annTextInput) {
        annTextInput.addEventListener('input', (e) => {
            saveAnnotationText(e.target.value);
        });
    }

    // Annotation Bookmark actions
    const btnAddAnnBookmark = document.getElementById('btn-add-annotation-bookmark');
    if (btnAddAnnBookmark) {
        btnAddAnnBookmark.addEventListener('click', () => {
            const form = document.getElementById('annotation-bookmark-form');
            const labelInput = document.getElementById('annotation-bookmark-label');
            const f = state.viewer.activeFile;

            form.classList.remove('hidden');
            btnAddAnnBookmark.classList.add('hidden');

            if (f) {
                const pageNum = f.type === 'pdf' ? state.viewer.pageNum : 1;
                const pageDesc = f.type === 'pdf' ? `Page ${pageNum}` : "";
                const cleanName = f.name.replace(/\.[^/.]+$/, "").replace(/_/g, ' ');
                labelInput.value = pageDesc ? `Annotation - ${cleanName} - ${pageDesc}` : `Annotation - ${cleanName}`;
            }

            labelInput.focus();
            labelInput.select();
        });
    }

    const btnCancelAnnBookmark = document.getElementById('btn-cancel-annotation-bookmark');
    if (btnCancelAnnBookmark) {
        btnCancelAnnBookmark.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });
        btnCancelAnnBookmark.addEventListener('click', () => {
            document.getElementById('annotation-bookmark-form').classList.add('hidden');
            document.getElementById('btn-add-annotation-bookmark').classList.remove('hidden');
        });
    }

    const btnSaveAnnBookmark = document.getElementById('btn-save-annotation-bookmark');
    if (btnSaveAnnBookmark) {
        btnSaveAnnBookmark.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });
        btnSaveAnnBookmark.addEventListener('click', async () => {
            const labelInput = document.getElementById('annotation-bookmark-label');
            const label = labelInput.value.trim();
            if (!label || !state.viewer.activeFile) return;

            const path = state.viewer.activeFile.path;
            const type = state.viewer.activeFile.type;

            let posData = {};
            let posDesc = "";

            if (type === 'pdf') {
                posData = { page: state.viewer.pageNum };
                posDesc = `Pg ${state.viewer.pageNum}`;
            } else {
                const container = document.getElementById('viewer-canvas-container');
                posData = { scroll: container.scrollTop };
                posDesc = `Scroll ${Math.round(container.scrollTop)}px`;
            }

            if (!state.metadata.bookmarks[path]) state.metadata.bookmarks[path] = [];
            state.metadata.bookmarks[path].push({ label, posData, posDesc, isAnnotation: true });

            await saveMetadata();
            renderBookmarks();
            updateCardMeta(path);
            renderSidebarBookmarks();

            labelInput.value = "";
            document.getElementById('annotation-bookmark-form').classList.add('hidden');
            document.getElementById('btn-add-annotation-bookmark').classList.remove('hidden');
        });
    }

    const annBookmarkLabel = document.getElementById('annotation-bookmark-label');
    if (annBookmarkLabel) {
        annBookmarkLabel.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                btnSaveAnnBookmark.click();
            } else if (e.key === 'Escape') {
                btnCancelAnnBookmark.click();
            }
        });
    }

    // Annotation settings behavior listener
    document.getElementById('setting-annotations').addEventListener('change', (e) => {
        state.settings.annotationBehavior = e.target.value;
        saveSettings();
        updateAnnotationsPanelVisibility();
    });

    const elBtnPrevPage = document.getElementById('btn-prev-page');

    if (elBtnPrevPage) elBtnPrevPage.onclick = () => goToPage(state.viewer.pageNum - 1);
    const elBtnNextPage = document.getElementById('btn-next-page');
    if (elBtnNextPage) elBtnNextPage.onclick = () => goToPage(state.viewer.pageNum + 1);
    const elPageNumInput = document.getElementById('page-num-input');
    if (elPageNumInput) elPageNumInput.addEventListener('change', (e) => {
        const page = parseInt(e.target.value);
        if (page >= 1) goToPage(page);
        else e.target.value = state.viewer.pageNum;
    });

    document.addEventListener('keydown', (e) => {
        if (!state.viewer.activeFile || state.viewer.activeFile.type !== 'pdf' || !state.viewer.pdfDoc) return;
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || layoutShown || tableNow?.docked) return;

        if (e.key === 'ArrowLeft' || e.key === 'PageUp') goToPage(state.viewer.pageNum - 1);
        else if (e.key === 'ArrowRight' || e.key === 'PageDown') goToPage(state.viewer.pageNum + 1);
        else return;
        e.preventDefault();
    });

    const elBtnZoomIn = document.getElementById('btn-zoom-in');

    if (elBtnZoomIn) elBtnZoomIn.addEventListener('click', () => setZoom(0.25));
    const elBtnZoomOut = document.getElementById('btn-zoom-out');
    if (elBtnZoomOut) elBtnZoomOut.addEventListener('click', () => setZoom(-0.25));
    const elBtnZoomReset = document.getElementById('btn-zoom-reset');
    if (elBtnZoomReset) elBtnZoomReset.addEventListener('click', () => setZoom(0));

    // Tags Autocomplete
    initTagAutocomplete();

    // Bookmarks Tab
    const tabFolders = document.getElementById('tab-folders');
    const tabBookmarks = document.getElementById('tab-bookmarks');
    const panelFolders = document.getElementById('panel-folders');
    const panelBookmarks = document.getElementById('panel-bookmarks');

    if (tabFolders && tabBookmarks) {
        tabFolders.onclick = () => {
            tabFolders.classList.add('active');
            tabBookmarks.classList.remove('active');
            panelFolders.classList.remove('hidden');
            panelBookmarks.classList.add('hidden');
        };
        tabBookmarks.onclick = () => {
            tabBookmarks.classList.add('active');
            tabFolders.classList.remove('active');
            panelBookmarks.classList.remove('hidden');
            panelFolders.classList.add('hidden');
            renderSidebarBookmarks();
        };
    }

    const elBtnAddBookmark = document.getElementById('btn-add-bookmark');

    if (elBtnAddBookmark) elBtnAddBookmark.addEventListener('click', () => {
        document.getElementById('add-bookmark-form').classList.remove('hidden');
        document.getElementById('bookmark-label-input').focus();
    });
    const elBtnCancelBookmark = document.getElementById('btn-cancel-bookmark');
    if (elBtnCancelBookmark) {
        elBtnCancelBookmark.addEventListener('mousedown', (e) => e.preventDefault());
        elBtnCancelBookmark.addEventListener('click', () => {
            document.getElementById('add-bookmark-form').classList.add('hidden');
        });
    }
    const elBtnSaveBookmark = document.getElementById('btn-save-bookmark');
    if (elBtnSaveBookmark) {
        elBtnSaveBookmark.addEventListener('mousedown', (e) => e.preventDefault());
        elBtnSaveBookmark.addEventListener('click', saveBookmark);
    }
    const elBookmarkLabelInput = document.getElementById('bookmark-label-input');
    if (elBookmarkLabelInput) elBookmarkLabelInput.addEventListener('keydown', (e) => {
        if(e.key === 'Enter') saveBookmark();
    });

    initSettingsWindow();

    const elToggleExt = document.getElementById('setting-show-ext');
    if (elToggleExt) {
        elToggleExt.addEventListener('change', (e) => {
            state.settings.showExtensions = e.target.checked;
            saveSettings();
            applySettingsToUI();
            renderGrid();
            renderViewerHeader();
            renderSidebarBookmarks();
        });
    }

    const elToggleCompact = document.getElementById('setting-compact-grid');
    if (elToggleCompact) {
        elToggleCompact.addEventListener('change', (e) => {
            state.settings.compactGrid = e.target.checked;
            saveSettings();
            applySettingsToUI();
        });
    }

    const settingThumbnails = document.getElementById('setting-thumbnails');
    if (settingThumbnails) {
        settingThumbnails.addEventListener('change', (e) => {
            state.settings.showThumbnails = e.target.checked;
            saveSettings();
            renderGrid();
        });
    }


    onSettingsButton('btn-scan-new', 'Scanning\u2026', scanDirectory);
    onSettingsButton('btn-reindex-all', 'Working\u2026', async () => {
        await clearThumbnailCache();
        await scanDirectory();
    }, 'Make all pictures again? This can take a while.');
    onSettingsButton('btn-clear-cache', 'Clearing\u2026', async () => {
        await clearThumbnailCache();
        renderGrid();
    });
    onSettingsButton('btn-clear-websites', 'Clearing\u2026', () => window.kvAPI.clearWebsiteData());

    // Data Sync
    const elBtnExportData = document.getElementById('btn-export-data');
    if (elBtnExportData) elBtnExportData.addEventListener('click', exportBackup);

    const elBtnImportData = document.getElementById('btn-import-data');

    if (elBtnImportData) elBtnImportData.addEventListener('click', () => {
        document.getElementById('import-data-input').click();
    });

    const elImportDataInput = document.getElementById('import-data-input');

    if (elImportDataInput) elImportDataInput.addEventListener('change', importBackup);

    const elBtnClearData = document.getElementById('btn-clear-data');

    if (elBtnClearData) elBtnClearData.addEventListener('click', clearAllData);

    // Automatic backups
    window.kvAPI.backupFolder().then(showBackupFolder);
    document.getElementById('btn-open-backups').addEventListener('click', () => window.kvAPI.openBackups());
    document.getElementById('btn-backup-folder-default').addEventListener('click', () => changeBackupFolder(null));
    document.getElementById('btn-backup-folder-change').addEventListener('click', async () => {
        const dir = await window.kvAPI.selectFolder({ title: 'Choose a folder for automatic backups' });
        if (dir) changeBackupFolder(dir);
    });

    // Title bar window controls
    const btnMinimize = document.getElementById('btn-minimize');
    if (btnMinimize) btnMinimize.addEventListener('click', () => window.kvAPI.windowControl('minimize'));

    const btnMaximize = document.getElementById('btn-maximize');
    if (btnMaximize) btnMaximize.addEventListener('click', () => window.kvAPI.windowControl('maximize'));

    const btnClose = document.getElementById('btn-close');
    if (btnClose) btnClose.addEventListener('click', () => window.kvAPI.windowControl('close'));

    // Double-click on title bar to maximize
    const titleBar = document.getElementById('title-bar');
    if (titleBar) {
        titleBar.addEventListener('dblclick', () => {
            window.kvAPI.windowControl('maximize');
        });
    }

    // Delete Recipe button listener
    const btnDeleteRecipe = document.getElementById('btn-delete-recipe');
    if (btnDeleteRecipe) {
        btnDeleteRecipe.addEventListener('click', () => {
            if (!state.viewer.activeFile) return;
            showDeleteRecipeModal(state.viewer.activeFile);
        });
    }

    // Initialize Conversion Calculator
    initConverter();

    // Initialize High-Altitude Baking Adjuster
    initAltitudeAdjuster();

    // Show the recipe in Explorer
    const btnShowExplorer = document.getElementById('btn-show-explorer');
    if (btnShowExplorer) {
        btnShowExplorer.addEventListener('click', () => {
            if (!state.viewer.activeFile) return;
            window.kvAPI.showInFolder(state.viewer.activeFile.path);
        });
    }

    // About panel
    document.getElementById('about-toggle')?.addEventListener('click', () => {
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('hidden'); ov.classList.add('visible'); }
        document.getElementById('about-panel').classList.add('open');
    });

    document.getElementById('btn-close-about')?.addEventListener('click', () => {
        document.getElementById('about-panel').classList.remove('open');
        const ov = document.getElementById('panel-overlay');
        if (ov) { ov.classList.remove('visible'); setTimeout(() => ov.classList.add('hidden'), 300); }
    });

    // Load the data and scan only now: a scan can take a while, and every button already works.
    try {
        const data = await loadStorage();
        restoreTimers(data.timers);
        if (data.theme) document.documentElement.setAttribute('data-theme', data.theme);

        // First launch check
        if (data.prevFolderName) {
            document.getElementById('reconnect-container').classList.remove('hidden');
            document.getElementById('prev-folder-name').textContent = data.prevFolderName;
        }

        if (state.settings.resolvedAbsolutePath) {
            state.absoluteRootPath = state.settings.resolvedAbsolutePath;
            await scanDirectory();
        } else {
            showWelcomeView();
        }
    } finally {
        window.kvAPI.appReady(); // the start window closes
    }
});
