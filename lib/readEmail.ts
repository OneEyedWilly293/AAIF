import "server-only";

export const MAX_EMAIL_BYTES = 10 * 1024 * 1024;
export const EMAIL_EXTENSIONS = [".txt", ".md", ".eml", ".msg", ".pdf"];

function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

function header(pairs: [string, string | undefined | null][]): string {
  return pairs
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

/** Plain text of one email: pasted text, .eml, .msg or a text-layer PDF. All read locally. */
export async function readEmailFile(name: string, buf: Buffer): Promise<string> {
  const ext = name.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? "";
  if (buf.length > MAX_EMAIL_BYTES) throw new Error("The file is larger than 10 MB.");

  if (ext === ".txt" || ext === ".md" || ext === "") return buf.toString("utf8").trim();

  if (ext === ".eml") {
    const { simpleParser } = await import("mailparser");
    const mail = await simpleParser(buf);
    const body = mail.text?.trim() || (typeof mail.html === "string" ? stripHtml(mail.html) : "");
    const head = header([
      ["Subject", mail.subject],
      ["From", mail.from?.text],
      ["Date", mail.date?.toISOString()],
    ]);
    return `${head}\n\n${body}`.trim();
  }

  if (ext === ".msg") {
    const mod = await import("@kenjiuno/msgreader");
    const MsgReader = ((mod as unknown as { default?: unknown }).default ?? mod) as unknown as new (
      b: ArrayBuffer,
    ) => { getFileData(): { subject?: string; senderName?: string; senderEmail?: string; body?: string; bodyHtml?: string } };
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    const data = new MsgReader(ab).getFileData();
    const body = data.body?.trim() || (data.bodyHtml ? stripHtml(data.bodyHtml) : "");
    const from = [data.senderName, data.senderEmail && `<${data.senderEmail}>`].filter(Boolean).join(" ");
    return `${header([["Subject", data.subject], ["From", from]])}\n\n${body}`.trim();
  }

  if (ext === ".pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    const clean = (Array.isArray(text) ? text.join("\n") : text).trim();
    if (!clean) throw new Error("The PDF has no text layer (scanned PDFs are not supported). Paste the text instead.");
    return clean;
  }

  throw new Error(`Unsupported file type "${ext}". Use ${EMAIL_EXTENSIONS.join(", ")} or paste the text.`);
}

export function subjectOf(text: string): string {
  const m = text.match(/^(?:subject|aihe)\s*:\s*(.+)$/im);
  if (m) return m[1].trim().slice(0, 140);
  const first = text.split("\n").find((l) => l.trim());
  return (first ?? "").trim().slice(0, 80);
}
