/**
 * Picks a short description and a picture out of a README.
 */

const MAX_LENGTH = 180;
const MAX_SENTENCES = 2;
const MIN_WORDS = 4;

// Paragraphs under these headings explain how to use a project, not what it is.
const SKIPPED_SECTION =
  /\b(install|installation|setup|set up|usage|instructions|getting started|quick ?start|how to|prerequisites|requirements|development|build|deploy(ment)?|table of contents|contents|contributing|license|credits|authors?)\b/i;

function cleanInline(text) {
  return text
    .replace(/!\[[^\]]*\](\([^)]*\)|\[[^\]]*\])/g, '') // images and badges
    .replace(/\[([^\]]*)\](\([^)]*\)|\[[^\]]*\])/g, '$1') // links
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/\*(\S(?:.*?\S)?)\*/g, '$1')
    .replace(/(^|\W)_(\S(?:.*?\S)?)_(?=\W|$)/g, '$1$2')
    .replace(/\\([\\`*_{}[\]()#+.!~-])/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHiddenAndCode(markdown) {
  return markdown
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---\n/, '') // front matter
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^ {0,3}(```+|~~~+)[\s\S]*?(^ {0,3}\1[`~]*[ \t]*$|$(?![\s\S]))/gm, '\n'); // fenced code
}

function findParagraphs(markdown) {
  const lines = stripHiddenAndCode(markdown)
    .replace(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi, (_, title) => `\n# ${title.replace(/\s+/g, ' ')}\n`)
    .replace(/^(\S[^\n]*)\n(=+|-{2,})[ \t]*$/gm, '# $1') // underlined headings
    .split('\n');

  const paragraphs = [];
  let current = [];
  let skipSection = false;
  let inOtherBlock = false; // list, table, quote or indented code

  const flush = () => {
    if (current.length > 0) paragraphs.push(cleanInline(current.join(' ')));
    current = [];
  };

  for (const line of lines) {
    const heading = line.match(/^ {0,3}#{1,6}\s+(.*)$/);
    if (heading) {
      flush();
      inOtherBlock = false;
      skipSection = SKIPPED_SECTION.test(heading[1]);
    } else if (line.trim() === '') {
      flush();
      inOtherBlock = false;
    } else if (
      /^\s*([-*+]|\d+[.)])\s/.test(line) ||
      /^\s*[|>]/.test(line) ||
      /^\s*([-*_#]\s*){3,}$/.test(line) ||
      (/^( {4}|\t)/.test(line) && current.length === 0)
    ) {
      flush();
      inOtherBlock = true;
    } else if (!skipSection && !inOtherBlock) {
      current.push(line);
    }
  }
  flush();
  return paragraphs;
}

function shorten(text) {
  const sentences = text.match(/[\s\S]+?[.!?](?=\s+[A-Z0-9"“(]|$)/g) || [text];
  let result = '';
  for (const sentence of sentences.slice(0, MAX_SENTENCES)) {
    if ((result + sentence).length > MAX_LENGTH) break;
    result += sentence;
  }
  if (result) return result.trim();

  const cut = text.slice(0, MAX_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:.—–-]+$/, '')}…`;
}

/** First one or two sentences of the first real paragraph, or null. */
export function getReadmeExcerpt(markdown) {
  if (!markdown) return null;
  const paragraph = findParagraphs(markdown).find(
    (text) =>
      text.split(' ').length >= MIN_WORDS &&
      !text.endsWith(':') && // introduces a list or code block
      !/^[\w ]{1,20}: ?https?:\/\/\S+$/.test(text) // "Live site: https://…"
  );
  return paragraph ? shorten(paragraph) : null;
}

// Status badges, icons and logos make poor thumbnails; SVGs are nearly always one of these.
const NOT_A_PICTURE = /\.svg($|[?#])|shields\.io|badge|devicon|skillicons|readme-stats/i;
const MIN_WIDTH = 100;

/**
 * Absolute URL of the first real picture in a README, or null. `baseUrl` is
 * the raw-content URL of the README's folder, for resolving relative paths.
 */
export function getReadmeImage(markdown, baseUrl) {
  if (!markdown) return null;
  const images = stripHiddenAndCode(markdown).matchAll(
    /!\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))[^)]*\)|<img\b[^>]*>/gi
  );

  for (const [tag, bracketed, plain] of images) {
    const src = bracketed || plain || tag.match(/\ssrc\s*=\s*["']([^"']+)["']/i)?.[1];
    const width = tag.match(/\swidth\s*=\s*["']?(\d+)(?!\d|%)/i)?.[1];
    if (!src || NOT_A_PICTURE.test(src) || (width && Number(width) < MIN_WIDTH)) continue;

    try {
      // A leading slash means the repository root, not the host.
      const url = new URL(src.replace(/^\/(?!\/)/, ''), baseUrl);
      if (url.protocol !== 'https:') continue;
      // Links to a file's GitHub page need to point at the file itself.
      return url.href.replace(
        /^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:blob|raw)\//,
        'https://raw.githubusercontent.com/$1/'
      );
    } catch {
      // Malformed address: try the next image.
    }
  }
  return null;
}
