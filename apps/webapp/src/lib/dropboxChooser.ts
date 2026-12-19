import { PHOTO_EXTENSIONS } from "@spottie/shared";
import { api } from "./api";

/** What came back from the Dropbox Chooser: any mix of folders and photos (shared links). */
export interface DropboxPick {
  folders: { url: string; name: string }[];
  files: { url: string; name: string }[];
}

/** The import requests for a pick: one per folder (subfolders included), one for all loose photos. */
export function dropboxImports(pick: DropboxPick): ({ url: string } | { files: { url: string; name: string }[] })[] {
  return [...pick.folders.map((f) => ({ url: f.url })), ...(pick.files.length ? [{ files: pick.files }] : [])];
}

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
 * Open Dropbox's own Chooser (call prepareDropbox first): folders and photos, several at once.
 * Shared links, because Dropbox refuses folder selection together with direct links; the server
 * downloads them (folders as a zip). Only our photo types are selectable. Null if cancelled.
 */
export function chooseFromDropbox(): Promise<DropboxPick | null> {
  if (!window.Dropbox) return Promise.reject(new Error("Dropbox is still loading. Try again in a moment."));
  return new Promise((resolve) => {
    window.Dropbox!.choose({
      linkType: "preview",
      multiselect: true,
      folderselect: true,
      extensions: [...PHOTO_EXTENSIONS],
      sizeLimit: 40 * 1024 * 1024,
      success: (picked) =>
        resolve({
          folders: picked.filter((f) => f.isDir).map((f) => ({ url: f.link, name: f.name })),
          files: picked.filter((f) => !f.isDir).map((f) => ({ url: f.link, name: f.name })),
        }),
      cancel: () => resolve(null),
    });
  });
}
