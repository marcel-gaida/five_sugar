// ============================================================
// Folder access for browsers without a folder picker (Firefox)
// Chrome and Edge can keep a folder open and save into it. Firefox can only
// read a folder that is chosen anew each time, so files are read from that
// choice and anything to be saved goes to the downloads.
// Does nothing in Chrome and Edge.
// ============================================================
const FOLDER_IS_WRITABLE = typeof window.showDirectoryPicker === 'function';

if (!FOLDER_IS_WRITABLE) {
    const appName = document.title;
    const notFound = (name) => new DOMException(`${name} was not found.`, 'NotFoundError');

    /** A file from the chosen folder, used like a FileSystemFileHandle. */
    class PickedFile {
        kind = 'file';
        constructor(name, file) { this.name = name; this.file = file; }
        async getFile() { return this.file; }
        async createWritable() {
            const parts = [];
            return {
                write: async (data) => { parts.push(data); },
                close: async () => {
                    const type = this.name.endsWith('.html') ? 'text/html' : 'application/octet-stream';
                    this.file = new File(parts, this.name, { type });
                    downloadFile(this.file);
                }
            };
        }
    }

    /** A folder from the choice, used like a FileSystemDirectoryHandle. */
    class PickedFolder {
        kind = 'directory';
        entries = new Map();
        constructor(name) { this.name = name; }
        async *values() { yield* [...this.entries.values()]; }
        async *keys() { yield* [...this.entries.keys()]; }
        async queryPermission() { return 'granted'; }
        async requestPermission() { return 'granted'; }
        find(name, kind, create, make) {
            const entry = this.entries.get(name);
            if (entry && entry.kind !== kind) throw new DOMException(`${name} is not a ${kind}.`, 'TypeMismatchError');
            if (entry) return entry;
            if (!create) throw notFound(name);
            this.entries.set(name, make());
            return this.entries.get(name);
        }
        async getFileHandle(name, { create = false } = {}) {
            return this.find(name, 'file', create, () => new PickedFile(name, new File([], name)));
        }
        async getDirectoryHandle(name, { create = false } = {}) {
            return this.find(name, 'directory', create, () => new PickedFolder(name));
        }
        async removeEntry() { throw new DOMException('This browser cannot delete files.', 'NotAllowedError'); }
    }

    function downloadFile(file) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        showFolderNotice(`"${file.name}" is in your downloads. ` + (file.name.endsWith('.html')
            ? `Move it into your library folder, so that ${appName} finds it next time.`
            : 'Keep it somewhere safe.'));
    }

    function showFolderNotice(text) {
        document.getElementById('folder-notice')?.remove();
        const box = document.createElement('div');
        box.id = 'folder-notice';
        box.setAttribute('role', 'status');
        const message = document.createElement('span');
        message.textContent = text;
        const close = document.createElement('button');
        close.className = 'btn btn-secondary';
        close.textContent = 'OK';
        close.onclick = () => box.remove();
        box.append(message, close);
        document.body.appendChild(box);
    }

    /** Turn the flat list of chosen files back into folders. Null if there are no files. */
    function folderFromFiles(files) {
        let root = null;
        for (const file of files) {
            const parts = file.webkitRelativePath.split('/');
            root ??= new PickedFolder(parts[0]);
            let folder = root;
            for (const part of parts.slice(1, -1)) {
                if (!folder.entries.has(part)) folder.entries.set(part, new PickedFolder(part));
                folder = folder.entries.get(part);
            }
            folder.entries.set(file.name, new PickedFile(file.name, file));
        }
        return root;
    }

    window.showDirectoryPicker = () => new Promise((resolve, reject) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.webkitdirectory = true;
        input.onchange = () => {
            const root = folderFromFiles(input.files);
            if (root) return resolve(root);
            showFolderNotice('This folder has no files. Please choose another one.');
            reject(new DOMException('The folder is empty.', 'AbortError'));
        };
        input.oncancel = () => reject(new DOMException('No folder was chosen.', 'AbortError'));
        input.click();
    });

    document.documentElement.classList.add('folder-read-only');
    const note = document.createElement('p');
    note.className = 'folder-note';
    note.textContent = `Firefox asks for your folder each time you open ${appName}. It calls this an upload, but your files stay on your computer. `
        + 'Your tags, ratings and bookmarks are kept in Firefox. To have a copy of them, export your data in Settings.';
    document.getElementById('btn-select-folder').after(note);
}
