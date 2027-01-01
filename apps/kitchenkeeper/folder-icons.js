/**
 * KitchenKeeper: choosing an icon for a folder.
 */

function openFolderIconPicker(folderPath, currentIconKey) {
    const overlay = document.getElementById('modal-icon-picker');
    const grid = document.getElementById('icon-picker-grid');
    grid.innerHTML = '';

    // Group icons by category
    const grouped = {
        'General': [],
        'Collection': [],
        'Food': []
    };

    // Handle legacy map for current icon visual selection
    let activeKey = LEGACY_FOLDER_ICON_KEY_MAP[currentIconKey] || currentIconKey;
    if (!activeKey) activeKey = 'folder-default';

    FOLDER_ICON_REGISTRY.forEach(icon => {
        if (grouped[icon.category]) {
            grouped[icon.category].push(icon);
        } else {
            grouped['General'].push(icon);
        }
    });

    for (const [catName, icons] of Object.entries(grouped)) {
        if (icons.length === 0) continue;

        const header = document.createElement('div');
        header.className = 'icon-picker-category-header';
        header.textContent = catName;
        grid.appendChild(header);

        icons.forEach(icon => {
            const choice = document.createElement('div');
            choice.className = `icon-choice ${icon.key === activeKey ? 'active' : ''}`;
            choice.innerHTML = `
                <svg viewBox="0 0 24 24" fill="currentColor">${icon.svg}</svg>
                <span>${icon.label}</span>
            `;
            choice.onclick = () => {
                if (!state.metadata.folderIcons) state.metadata.folderIcons = {};
                state.metadata.folderIcons[folderPath] = icon.key;
                saveMetadata();
                renderSidebar();
                overlay.classList.add('hidden');
            };
            grid.appendChild(choice);
        });
    }

    overlay.classList.remove('hidden');
}
