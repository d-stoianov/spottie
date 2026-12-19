import { api } from "./api";

/** What came back from the Dropbox Chooser: a folder (shared link) or photos (temporary direct links). */
export type DropboxPick = { url: string; name: string } | { files: { url: string; name: string }[] };

interface ChooserFile {
  link: string;
  name: string;
  isDir: boolean;
}
declare global {
  interface Window {
    Dropbox?: {
      choose: (opts: {
        success: (files: ChooserFile[]) => void;
        cancel?: () => void;
        linkType: "direct" | "preview";
        multiselect: boolean;
        extensions?: string[];
        folderselect?: boolean;
        sizeLimit?: number;
      }) => void;
    };
  }
}

let loading: Promise<void> | null = null;
/** Load Dropbox's drop-in script with our app key (once). */
function loadChooser(appKey: string): Promise<void> {
  if (window.Dropbox) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://www.dropbox.com/static/api/2/dropins.js";
    script.id = "dropboxjs";
    script.dataset.appKey = appKey;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Dropbox couldn't load. Check your connection and try again."));
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Fetch the app key and load the Chooser script ahead of time: Dropbox opens a popup, and
 * browsers only allow that straight from a click, so nothing may be awaited on click.
 */
export function prepareDropbox(): Promise<void> {
  return api<{ appKey: string }>("/imports/dropbox/config").then(({ appKey }) => loadChooser(appKey));
}

/**
 * Open Dropbox's own Chooser (call prepareDropbox first). People pick a folder or photos; we get
 * a folder link or direct download links (valid about 4 hours; the import starts right away).
 * Resolves null if cancelled.
 */
export function chooseFromDropbox(): Promise<DropboxPick | null> {
  if (!window.Dropbox) return Promise.reject(new Error("Dropbox is still loading. Try again in a moment."));
  return new Promise((resolve) => {
    window.Dropbox!.choose({
      linkType: "direct",
      multiselect: true,
      folderselect: true,
      extensions: ["images"],
      sizeLimit: 40 * 1024 * 1024,
      success: (files) => {
        const folder = files.find((f) => f.isDir);
        if (folder) resolve({ url: folder.link, name: folder.name });
        else resolve({ files: files.map((f) => ({ url: f.link, name: f.name })) });
      },
      cancel: () => resolve(null),
    });
  });
}
