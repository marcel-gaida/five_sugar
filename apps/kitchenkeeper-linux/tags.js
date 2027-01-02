/**
 * KitchenKeeper: tags of the open recipe, and tags for several recipes.
 */

/** The tag with this name. Upper and lower case are the same. */
const tagNamed = (label) => state.tagLibrary.find(t => t.label.toLowerCase() === label.trim().toLowerCase());

let tagChoice = 0; // the entry of the list that Enter takes

/** The list below "Add tag": every tag, with a tick on the ones this recipe has. */
function renderTagChoices(keepPlace) {
  const file = state.viewer.activeFile;
  const list = document.getElementById('tag-autocomplete-dropdown');
  const input = document.getElementById('viewer-tag-input');
  if (!file) return;
  const text = input.value.trim(), query = text.toLowerCase();
  const place = list.scrollTop;
  const have = tagsOf(file.path);
  const begins = (t) => t.label.toLowerCase().startsWith(query);
  const found = state.tagLibrary.filter(t => t.label.toLowerCase().includes(query))
    .sort((a, b) => begins(b) - begins(a) || a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true }));
  list.innerHTML = '';
  const add = (html, className, action) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.tabIndex = -1;
    item.className = `autocomplete-item ${className}`;
    item.innerHTML = html;
    item.onclick = action;
    list.appendChild(item);
    return item;
  };
  for (const tag of found) {
    const on = have.includes(tag.label);
    const item = add(`<span class="autocomplete-dot" style="background:${safeColor(tag.color)}"></span><span class="autocomplete-name">${escapeHtml(tag.label)}</span>${on ? '<span aria-hidden="true">\u2713</span>' : ''}`, '', () => {
      if (on) removeTagFromFile(file.path, tag.label); else addTagToFile(file.path, tag.label);
      input.value = '';
      renderTagChoices(!query);
    });
    item.setAttribute('aria-pressed', String(on));
  }
  if (query && !tagNamed(text)) {
    add(`+ Create \u201c${escapeHtml(text)}\u201d`, 'autocomplete-create', () => {
      state.tagLibrary.push({ id: crypto.randomUUID(), label: text, color: document.getElementById('viewer-tag-color').value, isDefault: false });
      saveTagLibrary();
      addTagToFile(file.path, text);
      input.value = '';
      renderTagChoices();
    });
  }
  add('Manage tags', 'autocomplete-manage', () => { closeTagChoices(); openTagManager(); });
  if (!keepPlace) tagChoice = query ? 0 : -1;
  list.classList.remove('hidden');
  list.scrollTop = keepPlace ? place : 0;
  markTagChoice();
}

function markTagChoice() {
  const items = [...document.querySelectorAll('#tag-autocomplete-dropdown .autocomplete-item')];
  items.forEach((item, i) => item.classList.toggle('active', i === tagChoice));
}

function closeTagChoices() {
  document.getElementById('tag-autocomplete-dropdown').classList.add('hidden');
}

function tagInputKeys(e) {
  const list = document.getElementById('tag-autocomplete-dropdown');
  e.stopPropagation(); // the arrow keys would turn the page
  if (e.key === 'Escape') { e.preventDefault(); e.target.value = ''; closeTagChoices(); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter') return;
  e.preventDefault();
  if (list.classList.contains('hidden')) { renderTagChoices(); return; }
  const items = list.children;
  if (e.key === 'Enter') {
    const item = items[tagChoice];
    // Typing the name of a tag that is already there does not take it off.
    if (e.target.value.trim() && item?.getAttribute('aria-pressed') === 'true') { e.target.value = ''; renderTagChoices(); return; }
    item?.click();
    return;
  }
  tagChoice = (Math.max(tagChoice, e.key === 'ArrowDown' ? -1 : 0) + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
  markTagChoice();
  items[tagChoice].scrollIntoView({ block: 'nearest' });
}

function initTagAutocomplete() {
  const input = document.getElementById('viewer-tag-input');
  const list = document.getElementById('tag-autocomplete-dropdown');
  input.addEventListener('focus', () => renderTagChoices());
  input.addEventListener('click', () => { if (list.classList.contains('hidden')) renderTagChoices(); });
  input.addEventListener('input', () => renderTagChoices());
  input.addEventListener('keydown', tagInputKeys);
  input.addEventListener('blur', closeTagChoices);
  list.addEventListener('mousedown', (e) => e.preventDefault()); // the field stays active, so several tags can be chosen
  document.getElementById('btn-menu-tags').addEventListener('click', () => input.focus({ preventScroll: true }));
}

function addTagToFile(filePath, label) {
  if (tagsOf(filePath).includes(label)) return;
  state.metadata.tags[filePath] = [...tagsOf(filePath), label];
  afterTagsOfFile(filePath);
}

function removeTagFromFile(filePath, label) {
  state.metadata.tags[filePath] = tagsOf(filePath).filter(t => t !== label);
  afterTagsOfFile(filePath);
}

function afterTagsOfFile(filePath) {
  saveMetadata();
  renderViewerTags();
  updateCardMeta(filePath);
  refreshFilteredGrid();
}

function renderViewerTags() {
  const container = document.getElementById('viewer-tags-container');
  if (!container || !state.viewer.activeFile) return;
  const path = state.viewer.activeFile.path;
  container.innerHTML = '';
  tagsOf(path).forEach((label) => {
    const chip = document.createElement('span');
    chip.className = 'tag-chip removable';
    chip.style.backgroundColor = safeColor(state.tagLibrary.find(t => t.label === label)?.color || '#8a6e5c');
    chip.style.color = '#fff';
    chip.innerHTML = `${escapeHtml(label)} <button class="tag-remove" title="Take this tag off" aria-label="Take off ${escapeHtml(label)}">&times;</button>`;
    chip.querySelector('.tag-remove').onclick = () => removeTagFromFile(path, label);
    container.appendChild(chip);
  });
  renderSuggestions();
}

document.addEventListener('DOMContentLoaded', () => {
    // BULK TAGS
    const btnBulkAddTags = document.getElementById('btn-bulk-add-tags');
    const btnBulkRemoveTags = document.getElementById('btn-bulk-remove-tags');
    const modalBulkTags = document.getElementById('modal-bulk-tags');
    const btnCancelBulkTags = document.getElementById('btn-cancel-bulk-tags');
    const btnConfirmBulkTags = document.getElementById('btn-confirm-bulk-tags');
    const bulkTagsTitle = document.getElementById('bulk-tag-modal-title');
    const bulkTagsList = document.getElementById('bulk-tag-list');

    let bulkTagAction = 'add'; // 'add' or 'remove'
    let selectedBulkTags = new Set();

    function openBulkTagsModal(action) {
        if (!modalBulkTags || !bulkTagsList) return;
        bulkTagAction = action;
        if (bulkTagsTitle) bulkTagsTitle.textContent = action === 'add' ? 'Add Tags' : 'Remove Tags';
        bulkTagsList.innerHTML = '';
        selectedBulkTags.clear();

        if (!state.tagLibrary) state.tagLibrary = [];
        state.tagLibrary.forEach(tag => {
            const pill = document.createElement('button');
            pill.style.padding = '6px 12px';
            pill.style.borderRadius = '999px';
            pill.style.border = `1px solid ${tag.color}`;
            pill.style.background = 'transparent';
            pill.style.color = 'var(--color-text)';
            pill.style.cursor = 'pointer';
            pill.style.fontSize = 'var(--text-sm)';
            pill.style.transition = 'all 0.2s';
            pill.textContent = tag.label;

            pill.onclick = () => {
                if (selectedBulkTags.has(tag.label)) {
                    selectedBulkTags.delete(tag.label);
                    pill.style.background = 'transparent';
                    pill.style.color = 'var(--color-text)';
                    pill.textContent = tag.label;
                } else {
                    selectedBulkTags.add(tag.label);
                    pill.style.background = tag.color;
                    pill.style.color = '#fff';
                    pill.textContent = `✓ ${tag.label}`;
                }
            };

            bulkTagsList.appendChild(pill);
        });
        modalBulkTags.classList.remove('hidden');
    }

    if (btnBulkAddTags) {
        btnBulkAddTags.addEventListener('click', () => openBulkTagsModal('add'));
    }

    if (btnBulkRemoveTags) {
        btnBulkRemoveTags.addEventListener('click', () => openBulkTagsModal('remove'));
    }

    if (btnCancelBulkTags && modalBulkTags) {
        btnCancelBulkTags.addEventListener('click', () => modalBulkTags.classList.add('hidden'));
    }

    if (btnConfirmBulkTags && modalBulkTags) {
        btnConfirmBulkTags.addEventListener('click', async () => {
            if (selectedBulkTags.size === 0 || state.selection.size === 0) {
                modalBulkTags.classList.add('hidden');
                return;
            }

            state.selection.forEach(path => {
                if (!state.metadata.tags) state.metadata.tags = {};
                if (!state.metadata.tags[path]) state.metadata.tags[path] = [];

                selectedBulkTags.forEach(tagLabel => {
                    if (bulkTagAction === 'add') {
                        if (!state.metadata.tags[path].includes(tagLabel)) {
                            state.metadata.tags[path].push(tagLabel);
                        }
                    } else {
                        state.metadata.tags[path] = state.metadata.tags[path].filter(t => t !== tagLabel);
                    }
                });
            });

            await saveMetadata();
            if (typeof renderGrid === 'function') renderGrid();
            modalBulkTags.classList.add('hidden');
        });
    }

    // ICON PICKER
    const btnCancelIconPicker = document.getElementById('btn-cancel-icon-picker');
    const modalIconPicker = document.getElementById('modal-icon-picker');

    if (btnCancelIconPicker && modalIconPicker) {
        btnCancelIconPicker.addEventListener('click', () => {
            modalIconPicker.classList.add('hidden');
        });
    }
});
