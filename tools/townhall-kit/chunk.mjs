// Splits the plain text of an Italian municipal act into article-sized chunks.
// Handles the heading styles found in statutes and regulations:
//   "ARTICOLO 1", "Art. 1 - (Finalità)", "ART. 01", "Art. 1. Oggetto del Regolamento".

const HEADING = /^(?:art(?:icolo)?)\.?\s*0*(\d{1,3})(?:\s*(?:bis|ter|quater))?\s*(?:[-–.:)]\s*)?(.*)$/i;
const MAX_CHARS = 1800;
const MIN_PREAMBLE = 200;

/**
 * Normalise extracted PDF text: unify line breaks, drop page numbers and empty runs.
 */
export function cleanText(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\f/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => !/^\d{1,3}$/.test(line)) // bare page numbers
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

/**
 * True when a line looks like an article heading and not like a table-of-contents entry.
 */
function headingOf(line) {
  if (line.length > 140 || /\.{4,}/.test(line)) return null;
  const match = HEADING.exec(line);
  if (!match) return null;
  const rest = match[2].replace(/^\(|\)$/g, "").trim();
  // "Art. 5 del decreto..." inside a sentence is not a heading.
  if (/^(del|della|dello|dei|delle|comma|c\.|legge|d\.?lgs|tuel|e\s)/i.test(rest)) return null;
  return { number: Number(match[1]), title: rest };
}

/**
 * Split a document into chunks of whole articles, cutting long articles at paragraphs.
 *
 * :param text: Plain text of the document.
 * :param meta: Fields copied into every chunk (title, materia, source_url, ...).
 * :param idPrefix: Prefix for chunk ids, unique per document.
 * :return: [{id, article, body, ...meta}]
 */
export function chunkDocument(text, meta, idPrefix) {
  const lines = cleanText(text).split("\n");
  const sections = [];
  let current = { article: "", lines: [] };
  for (let i = 0; i < lines.length; i += 1) {
    const heading = headingOf(lines[i]);
    if (heading) {
      sections.push(current);
      let title = heading.title;
      // Statutes often put the article title on the next line.
      if (!title && lines[i + 1] && lines[i + 1].length < 90 && !headingOf(lines[i + 1])) {
        title = lines[i + 1].replace(/^\(|\)$/g, "");
        i += 1;
      }
      current = { article: `Art. ${heading.number}${title ? ` – ${title}` : ""}`, lines: [] };
      continue;
    }
    current.lines.push(lines[i]);
  }
  sections.push(current);

  const chunks = [];
  for (const section of sections) {
    const body = section.lines.join("\n").trim();
    // Table-of-contents entries have (almost) no body.
    if (body.length < 40) continue;
    if (!section.article && body.length < MIN_PREAMBLE) continue;
    for (const part of splitLong(body)) {
      chunks.push({
        ...meta,
        id: `${idPrefix}:${chunks.length}`,
        article: section.article || "Premessa",
        body: part,
      });
    }
  }
  return chunks;
}

/**
 * Cut a long text at paragraph breaks into parts of at most MAX_CHARS.
 */
function splitLong(body) {
  if (body.length <= MAX_CHARS) return [body];
  const parts = [];
  let buffer = "";
  for (const paragraph of body.split(/\n(?=\S)/)) {
    if (buffer && buffer.length + paragraph.length + 1 > MAX_CHARS) {
      parts.push(buffer);
      buffer = "";
    }
    buffer = buffer ? `${buffer}\n${paragraph}` : paragraph;
    while (buffer.length > MAX_CHARS) {
      parts.push(buffer.slice(0, MAX_CHARS));
      buffer = buffer.slice(MAX_CHARS);
    }
  }
  if (buffer) parts.push(buffer);
  return parts;
}
