/**
 * KitchenKeeper: notes for each page of a recipe.
 */

function getActivePageKey() {
    const f = state.viewer.activeFile;
    if (!f) return null;
    const pageNum = f.type === 'pdf' ? state.viewer.pageNum : 1;
    return `page_${pageNum}`;
}

function renderAnnotationPanel() {
    const f = state.viewer.activeFile;
    if (!f) return;

    const pageKey = getActivePageKey();
    if (!pageKey) return;

    const pageNum = f.type === 'pdf' ? state.viewer.pageNum : 1;
    const titleEl = document.getElementById('annotations-panel-title');
    if (titleEl) {
        titleEl.textContent = f.type === 'pdf' ? `Page ${pageNum} Annotation` : "Recipe Annotation";
    }

    const textarea = document.getElementById('annotation-text-input');
    if (textarea) {
        const fileAnns = state.metadata.annotations[f.path] || {};
        textarea.value = fileAnns[pageKey] || "";
    }

    // Toggle bookmark container at the bottom
    const fileAnns = state.metadata.annotations[f.path] || {};
    const text = fileAnns[pageKey] || "";
    const container = document.getElementById('annotation-bookmark-action-container');
    if (container) {
        if (text.trim() !== "") {
            container.classList.remove('hidden');
        } else {
            container.classList.add('hidden');
            // Reset forms
            document.getElementById('annotation-bookmark-form').classList.add('hidden');
            document.getElementById('btn-add-annotation-bookmark').classList.remove('hidden');
        }
    }
}

function updateAnnotationsPanelVisibility() {
    const f = state.viewer.activeFile;
    const panel = document.getElementById('annotations-panel');
    if (!panel) return;

    if (!f) {
        panel.classList.remove('open');
        return;
    }

    const behavior = state.settings.annotationBehavior || "only-annotated";
    if (behavior === 'always') {
        panel.classList.add('open');
    } else if (behavior === 'only-annotated') {
        const pageKey = getActivePageKey();
        const fileAnns = state.metadata.annotations[f.path] || {};
        const hasAnn = !!(fileAnns[pageKey] && fileAnns[pageKey].trim() !== "");
        if (hasAnn) {
            panel.classList.add('open');
        } else {
            panel.classList.remove('open');
        }
    }
}

async function saveAnnotationText(text) {
    const f = state.viewer.activeFile;
    if (!f) return;

    const pageKey = getActivePageKey();
    if (!pageKey) return;

    if (!state.metadata.annotations[f.path]) {
        state.metadata.annotations[f.path] = {};
    }

    if (text.trim() === "") {
        delete state.metadata.annotations[f.path][pageKey];
        if (Object.keys(state.metadata.annotations[f.path]).length === 0) {
            delete state.metadata.annotations[f.path];
        }
    } else {
        state.metadata.annotations[f.path][pageKey] = text;
    }

    await saveMetadata();

    // Update the bookmark button visibility dynamically
    const container = document.getElementById('annotation-bookmark-action-container');
    if (container) {
        if (text.trim() !== "") {
            container.classList.remove('hidden');
        } else {
            container.classList.add('hidden');
            document.getElementById('annotation-bookmark-form').classList.add('hidden');
            document.getElementById('btn-add-annotation-bookmark').classList.remove('hidden');
        }
    }

    // Update markers on grid card
    updateCardMeta(f.path);
}
