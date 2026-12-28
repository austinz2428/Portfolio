/**
 * Picks a short description out of a README.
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
