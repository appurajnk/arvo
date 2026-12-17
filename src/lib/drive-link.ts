/**
 * Google Drive / Docs links on tasks.
 *
 * The server only ever requests Google's own Drive and Docs hosts, never an arbitrary address,
 * so a pasted link cannot be used to reach internal services.
 */

const HOSTS = new Set(["drive.google.com", "docs.google.com"]);

export type DriveKind = "file" | "folder" | "doc" | "sheet" | "slides" | "form";

export const DRIVE_KIND_LABEL: Record<string, string> = {
  file: "Drive file",
  folder: "Drive folder",
  doc: "Google Doc",
  sheet: "Google Sheet",
  slides: "Google Slides",
  form: "Google Form",
};

export type DriveRef = { url: string; kind: DriveKind; fileId: string | null };

/** Validates a pasted link. Returns null when it is not a Google Drive or Docs address. */
export function parseDriveUrl(raw: string): DriveRef | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !HOSTS.has(u.hostname) || u.username || u.password || u.port) return null;
  const path = u.pathname;
  const idIn = (re: RegExp) => path.match(re)?.[1] ?? null;
  let kind: DriveKind = "file";
  let fileId: string | null = null;
  if ((fileId = idIn(/^\/document\/(?:u\/\d+\/)?d\/([\w-]{10,})/))) kind = "doc";
  else if ((fileId = idIn(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{10,})/))) kind = "sheet";
  else if ((fileId = idIn(/^\/presentation\/(?:u\/\d+\/)?d\/([\w-]{10,})/))) kind = "slides";
  else if ((fileId = idIn(/^\/forms\/(?:u\/\d+\/)?d\/([\w-]{10,})/))) kind = "form";
  else if ((fileId = idIn(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]{10,})/))) kind = "folder";
  else if ((fileId = idIn(/^\/file\/(?:u\/\d+\/)?d\/([\w-]{10,})/))) kind = "file";
  else {
    const q = u.searchParams.get("id");
    fileId = q && /^[\w-]{10,}$/.test(q) ? q : null;
  }
  return { url: u.toString(), kind, fileId };
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16) || 32))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d) || 32))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

/** Reads Open Graph tags (and the page title as a fallback) out of an HTML page. */
export function parseOpenGraph(html: string): { title: string; description: string; image: string } {
  const og: Record<string, string> = {};
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (name: string) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
    const key = attr("property") ?? attr("name");
    const content = attr("content");
    if (!key || !content) continue;
    const k = (key[1] ?? key[2] ?? "").toLowerCase();
    if (!(k in og)) og[k] = decodeEntities(content[1] ?? content[2] ?? "").trim();
  }
  const pageTitle = decodeEntities(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] ?? "").trim();
  return {
    title: (og["og:title"] || pageTitle).slice(0, 300),
    description: (og["og:description"] || og["description"] || "").slice(0, 600),
    image: og["og:image"] || "",
  };
}

/** Only Google-hosted preview images are kept. */
function safeImage(src: string): string {
  try {
    const u = new URL(src);
    const ok = u.protocol === "https:" && (u.hostname === "google.com" || u.hostname.endsWith(".google.com") || u.hostname.endsWith(".googleusercontent.com"));
    return ok ? u.toString().slice(0, 1000) : "";
  } catch {
    return "";
  }
}

export type DrivePreview = { isPublic: boolean; title: string; description: string; image: string };

const PRIVATE: DrivePreview = { isPublic: false, title: "", description: "", image: "" };

/**
 * Opens the link the way a signed-out visitor would. If Google serves the page, the file is
 * public and its Open Graph preview is returned; if Google asks for sign-in, it is private.
 */
export async function fetchDrivePreview(ref: DriveRef): Promise<DrivePreview> {
  let url = ref.url;
  try {
    for (let hop = 0; hop < 5; hop++) {
      const res = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(7000),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)", Accept: "text/html", "Accept-Language": "en" },
      });
      if (res.status >= 300 && res.status < 400) {
        const next = new URL(res.headers.get("location") ?? "", url);
        // A hop to the sign-in page (or anywhere else) means the file is not public.
        if (next.protocol !== "https:" || !HOSTS.has(next.hostname)) return PRIVATE;
        url = next.toString();
        continue;
      }
      if (res.status !== 200 || !(res.headers.get("content-type") ?? "").includes("text/html")) return PRIVATE;

      // Read at most 600 KB: the tags we need are in the page head.
      const reader = res.body?.getReader();
      if (!reader) return PRIVATE;
      const decoder = new TextDecoder();
      let html = "";
      while (html.length < 600_000) {
        const { done, value } = await reader.read();
        if (done) break;
        html += decoder.decode(value, { stream: true });
      }
      await reader.cancel().catch(() => undefined);

      const og = parseOpenGraph(html);
      if (/^(sign in|google (drive|docs|sheets|slides|forms)\s*[-:]\s*(sign|access))/i.test(og.title)) return PRIVATE;
      const title = og.title.replace(/\s+-\s+Google (Drive|Docs|Sheets|Slides|Forms)$/i, "");
      const image = safeImage(og.image) || (ref.fileId && ref.kind !== "folder" ? `https://drive.google.com/thumbnail?id=${ref.fileId}&sz=w640` : "");
      return { isPublic: true, title, description: og.description, image };
    }
  } catch {
    // Network error or timeout: keep the link, without a preview.
  }
  return PRIVATE;
}
