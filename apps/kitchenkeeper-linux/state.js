/**
 * KitchenKeeper: what the app knows while it runs: settings, recipes, tags and the folder icons.
 */

/** The sign between the folders of a path. Linux paths start with a slash, Windows paths never do. */
const sepOf = (path) => path.startsWith('/') ? '/' : '\\';
const TRASH = typeof window !== 'undefined' && window.kvAPI?.isLinux ? 'trash' : 'Recycle Bin';

var state = {
    selection: new Set(),
    shoppingList: {
        isOpen: false,
        items: []
    },

    files: [], // Array of { handle, path, name, type, parentPath }
    folders: [], // Array of { path, name, level }
    currentPath: "",
    metadata: {
        tags: {}, // path -> []
        ratings: {}, // path -> number
        bookmarks: {} // path -> [{label, pos}]
    },
    tagLibrary: [],
    settings: {
        showExtensions: true,
        compactGrid: false,
        showThumbnails: true,
        viewMode: 'grid',
        cardSize: 160,
        theme: 'light',
        firstLoadCompleted: false,
        resolvedAbsolutePath: "",
        annotationBehavior: "only-annotated",
        showInFolderEnabled: false,
        cookGrams: false
    },
    searchQuery: '',
    filters: { type: 'all', rating: '0', status: 'all', tags: [], untagged: false },
    sortBy: 'name-asc',
    viewer: {
        activeFile: null,
        pdfDoc: null,
        pageNum: 1,
        zoom: 0.75,
        renderTask: null
    },
    converter: {
        selectedIngredient: null
    }
};

// Everything stored per recipe, by its file path. The same list is in data-store.js.
var PATH_MAPS = ['tags', 'ratings', 'bookmarks', 'annotations', 'shoppingLists', 'fileInfo', 'contents', 'customThumbnails', 'progress', 'cooking', 'dismissedTags', 'recipes', 'pageNotes'];

var DEFAULT_TAG_COLORS = ["#2c5e43","#d97d36","#4e6b5c","#8ca395","#c94a47","#e8c88a","#6f4e37","#4a6b82"];

var PREDEFINED_TAGS = [
    { label: "Dessert", color: "#2c5e43", isDefault: true },
    { label: "Baking", color: "#d97d36", isDefault: true },
    { label: "Mains", color: "#4e6b5c", isDefault: true },
    { label: "Appetizers", color: "#8ca395", isDefault: true },
    { label: "Quick & Easy", color: "#c94a47", isDefault: true },
    { label: "Vegetarian", color: "#e8c88a", isDefault: true },
    { label: "Vegan", color: "#6f4e37", isDefault: true },
    { label: "Gluten-Free", color: "#4a6b82", isDefault: true },
    { label: "Holiday", color: "#2c5e43", isDefault: true },
    { label: "Beginner", color: "#d97d36", isDefault: true },
    { label: "Advanced", color: "#4e6b5c", isDefault: true },
    { label: "Favorite", color: "#8ca395", isDefault: true }
];

var LEGACY_FOLDER_ICON_KEY_MAP = {
    'folder-books': 'folder-cookbook',
    'folder-notes': 'folder-family-recipes',
    'folder-baking': 'folder-baking',
    'folder-cooking': 'folder-cooking',
    'folder-desserts': 'folder-desserts'
};

var FOLDER_ICON_REGISTRY = [
  { key: 'folder-default', label: 'Default', category: 'General',
    svg: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>',
    sidebarSvg: '<path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/>' },
  { key: 'folder-favorites', label: 'Favorites', category: 'General',
    svg: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
    sidebarSvg: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' },
  { key: 'folder-archive', label: 'Archive', category: 'General',
    svg: '<path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/>',
    sidebarSvg: '<path d="M21 4H3C1.9 4 1 4.9 1 6v2h22V6c0-1.1-.9-2-2-2zm0 5H3v11c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9zm-5 5H8v-2h8v2z"/>' },

  { key: 'folder-cookbook', label: 'Cookbook', category: 'Collection',
    svg: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    sidebarSvg: '<path d="M21 4H3C1.9 4 1 4.9 1 6v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-1 14H13V6h7v12zM4 6h7v12H4V6z"/>' },
  { key: 'folder-family-recipes', label: 'Family Recipes', category: 'Collection',
    svg: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    sidebarSvg: '<path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>' },
  { key: 'folder-imported', label: 'Imported', category: 'Collection',
    svg: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
    sidebarSvg: '<path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/>' },
  { key: 'folder-test-kitchen', label: 'Test Kitchen', category: 'Collection',
    svg: '<path d="M9 3h6"/><path d="M10 9l-3 9"/><path d="M14 9l3 9"/><path d="M5.5 18h13"/><path d="M10 3v6"/><path d="M14 3v6"/><path d="M3 21h18"/>',
    sidebarSvg: '<path d="M20.8 18.4L15 9.11V4h1V2H8v2h1v5.11L3.2 18.4C2.71 19.19 3.28 20 4.2 20h15.6c.92 0 1.49-.81 1-1.6z"/>' },

  { key: 'folder-baking', label: 'Baking', category: 'Food',
    svg: '<path d="M7 10h10"/><path d="M8 14h8"/><path d="M6 18h12"/><path d="M12 2v6"/><path d="M12 2C8.69 2 6 4.69 6 8v14h12V8c0-3.31-2.69-6-6-6z"/>',
    sidebarSvg: '<path d="M18 10A4 4 0 0 0 14 6h-4a4 4 0 0 0-4 4H4a4 4 0 0 0 0 8h16a4 4 0 0 0 0-8h-2zM6 18h12v4H6z"/>' },
  { key: 'folder-cooking', label: 'Cooking', category: 'Food',
    svg: '<path d="M3 11h18"/><path d="M5 11V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M7 2v3"/><path d="M12 2v3"/><path d="M17 2v3"/><path d="M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
    sidebarSvg: '<path d="M5 7h14v4H5zm-1 6h16v8H4zm2 2h4v4H6zm6 0h4v4h-4z M7 2h2v3H7zm4 0h2v3h-2zm4 0h2v3h-2z"/>' },
  { key: 'folder-desserts', label: 'Desserts', category: 'Food',
    svg: '<path d="M12 2v2"/><path d="M16.5 4.5l-1.5 1.5"/><path d="M7.5 4.5l1.5 1.5"/><path d="M2 13h20"/><path d="M4 13l2 8h12l2-8"/><path d="M12 6a5 5 0 0 0-5 5h10a5 5 0 0 0-5-5z"/>',
    sidebarSvg: '<path d="M12 6a5 5 0 0 0-5 5h10a5 5 0 0 0-5-5z M4 13h16l-2 8H6l-2-8z M11 2h2v3h-2z"/>' },
  { key: 'folder-drinks', label: 'Drinks', category: 'Food',
    svg: '<path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/>',
    sidebarSvg: '<path d="M4 8h12v9a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8zm12 0h2a4 4 0 0 1 0 8h-2V8z M6 1h2v4H6zm4 0h2v4h-2zm4 0h2v4h-2z"/>' },
  { key: 'folder-breakfast', label: 'Breakfast', category: 'Food',
    svg: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.93 4.93l1.41 1.41"/><path d="M17.66 17.66l1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M4.93 19.07l1.41-1.41"/><path d="M17.66 6.34l1.41-1.41"/>',
    sidebarSvg: '<path d="M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M11 1h2v3h-2z M11 20h2v3h-2z M3.5 4.9l2.1-2.1 2.1 2.1-2.1 2.1z M18.4 19.8l2.1-2.1 2.1 2.1-2.1 2.1z M1 11h3v2H1z M20 11h3v2h-3z M3.5 19.1l2.1 2.1-2.1 2.1-2.1-2.1z M18.4 4.2l2.1 2.1-2.1 2.1-2.1-2.1z"/>' },
  { key: 'folder-dinner', label: 'Dinner', category: 'Food',
    svg: '<path d="M22 13H2"/><path d="M12 3C6.5 3 2 7.5 2 13h20c0-5.5-4.5-10-10-10z"/><path d="M12 3V1"/><path d="M10 1h4"/>',
    sidebarSvg: '<path d="M12 3C6.5 3 2 7.5 2 13h20c0-5.5-4.5-10-10-10z M12 3V1 M10 1h4 M2 15h20v2H2z M2 19h20v2H2z"/>' },
  { key: 'folder-snacks', label: 'Snacks', category: 'Food',
    svg: '<circle cx="12" cy="12" r="10"/><path d="M9.5 9.5v.01"/><path d="M14.5 9.5v.01"/><path d="M9.5 14.5v.01"/><path d="M14.5 14.5v.01"/><path d="M12 12v.01"/>',
    sidebarSvg: '<path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm-2.5 6a1.5 1.5 0 1 1-1.5 1.5A1.5 1.5 0 0 1 9.5 8zm0 5A1.5 1.5 0 1 1 8 14.5a1.5 1.5 0 0 1 1.5-1.5zm2.5-2.5a1.5 1.5 0 1 1-1.5 1.5 1.5 1.5 0 0 1 1.5-1.5zm2.5-2.5A1.5 1.5 0 1 1 13 9.5a1.5 1.5 0 0 1 1.5-1.5zm0 5A1.5 1.5 0 1 1 13 14.5 1.5 1.5 0 0 1 14.5 13z" fill-rule="evenodd"/>' },
  { key: 'folder-pantry', label: 'Pantry', category: 'Food',
    svg: '<path d="M8 2h8"/><path d="M9 2v4"/><path d="M15 2v4"/><path d="M6 6h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14h12"/>',
    sidebarSvg: '<path d="M9 2h6v4H9z M6 8h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z"/>' },
  { key: 'folder-ingredients', label: 'Ingredients', category: 'Food',
    svg: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    sidebarSvg: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/>' },
  { key: 'folder-seasonal', label: 'Seasonal', category: 'Food',
    svg: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><line x1="12" y1="22" x2="12" y2="12"/><line x1="12" y1="12" x2="20.5" y2="7.5"/><line x1="12" y1="12" x2="3.5" y2="7.5"/>',
    sidebarSvg: '<path d="M12 2l-3 5h6z M12 22l3-5H9z M2 12l5 3V9z M22 12l-5 3V9z M9.5 9.5h5v5h-5z"/>' },
  { key: 'folder-meal-prep', label: 'Meal Prep', category: 'Food',
    svg: '<path d="M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5z"/><path d="M4 15a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4z"/><line x1="12" y1="3" x2="12" y2="11"/><line x1="12" y1="13" x2="12" y2="21"/>',
    sidebarSvg: '<path d="M4 3h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm0 10h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z"/>' },
  { key: 'folder-healthy', label: 'Healthy', category: 'Food',
    svg: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    sidebarSvg: '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>' },
  { key: 'folder-comfort-food', label: 'Comfort Food', category: 'Food',
    svg: '<path d="M4 10h16"/><path d="M2 10a10 10 0 0 0 20 0z"/><path d="M7 2v4"/><path d="M12 2v4"/><path d="M17 2v4"/>',
    sidebarSvg: '<path d="M2 10a10 10 0 0 0 20 0H2z M6 2h2v5H6z M11 2h2v5h-2z M16 2h2v5h-2z"/>' },
  { key: 'folder-entertaining', label: 'Entertaining', category: 'Food',
    svg: '<path d="M17 10c-3 0-3-4-3-4s0-4 3-4 3 4 3 4-0 4-3 4z"/><path d="M17 10v10"/><path d="M14 20h6"/><path d="M7 10c-3 0-3-4-3-4s0-4 3-4 3 4 3 4-0 4-3 4z"/><path d="M7 10v10"/><path d="M4 20h6"/>',
    sidebarSvg: '<path d="M17 10c-3 0-3-4-3-4s0-4 3-4 3 4 3 4-0 4-3 4z M16 10v8h2v-8h-2z M13 20h8v2h-8v-2z M7 10c-3 0-3-4-3-4s0-4 3-4 3 4 3 4-0 4-3 4z M6 10v8h2v-8H6z M3 20h8v2H3v-2z"/>' }
];

function resolveFolderIcon(iconKey) {
    let activeKey = LEGACY_FOLDER_ICON_KEY_MAP[iconKey] || iconKey;
    return FOLDER_ICON_REGISTRY.find(i => i.key === activeKey) || FOLDER_ICON_REGISTRY[0];
}

var ALLOWED_EXTS = ['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif', '.html', '.htm', '.docx', '.epub', '.url'];
