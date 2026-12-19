import { api } from "./api";

/** What came back from Google's Drive Picker: one folder, or picked photos. */
export type DrivePick = { folderId: string; name: string } | { fileIds: string[] };

const FOLDER = "application/vnd.google-apps.folder";
const IMAGE_MIME = "image/jpeg,image/png,image/webp,image/heic,image/heif";

/* Google's Picker library (apis.google.com/js/api.js) is untyped here; keep it minimal. */
type PickerNs = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
declare global {
  interface Window {
    gapi?: { load: (lib: string, opts: { callback: () => void; onerror: () => void }) => void };
    google?: { picker?: PickerNs };
  }
}

let loading: Promise<PickerNs> | null = null;
function loadPicker(): Promise<PickerNs> {
  if (window.google?.picker) return Promise.resolve(window.google.picker);
  loading ??= new Promise<PickerNs>((resolve, reject) => {
    const fail = () => {
      loading = null;
      reject(new Error("Google Drive couldn't load. Check your connection and try again."));
    };
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onerror = fail;
    script.onload = () => window.gapi!.load("picker", { callback: () => resolve(window.google!.picker!), onerror: fail });
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Open Google's Drive Picker (drive.file: spottie only gets what the user picks).
 * Resolves with a folder or the picked photos, or null if the user closes it.
 */
export async function pickFromDrive(title: string): Promise<DrivePick | null> {
  const [cfg, picker] = await Promise.all([
    api<{ accessToken: string; apiKey: string; appId: string }>("/imports/google-drive/picker"),
    loadPicker(),
  ]);
  return new Promise((resolve) => {
    const view = new picker.DocsView(picker.ViewId.DOCS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMimeTypes(`${FOLDER},${IMAGE_MIME}`)
      .setMode(picker.DocsViewMode.GRID);
    const built = new picker.PickerBuilder()
      .addView(view)
      .enableFeature(picker.Feature.MULTISELECT_ENABLED)
      .enableFeature(picker.Feature.SUPPORT_DRIVES)
      .setMaxItems(2000)
      .setOAuthToken(cfg.accessToken)
      .setDeveloperKey(cfg.apiKey)
      .setAppId(cfg.appId)
      .setOrigin(window.location.origin)
      .setTitle(title)
      .setCallback((data: { action: string; docs?: { id: string; name: string; mimeType: string }[] }) => {
        if (data.action === picker.Action.PICKED && data.docs?.length) {
          const folder = data.docs.find((d) => d.mimeType === FOLDER);
          // The view only lists folders and our photo types; drop anything else just in case.
          const photos = data.docs.filter((d) => IMAGE_MIME.split(",").includes(d.mimeType));
          if (folder) resolve({ folderId: folder.id, name: folder.name });
          else if (photos.length) resolve({ fileIds: photos.map((d) => d.id) });
          else resolve(null);
        } else if (data.action === picker.Action.CANCEL) resolve(null);
      })
      .build();
    built.setVisible(true);
  });
}
