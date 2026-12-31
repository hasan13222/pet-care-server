import { FilterXSS, escapeAttrValue, friendlyAttrValue } from 'xss';

const COLOR = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i];
const STYLES = new Map([
  ['color', COLOR],
  ['background-color', COLOR],
  ['text-align', [/^(left|right|center|justify)$/]],
]);

const LINK = /^(https?:\/\/|mailto:|tel:|[/#]|\.\.?\/)/i;
const IMAGE = /^(https?:\/\/|data:image\/|\/|\.\.?\/)/i;

// What the post editor (Quill) produces. Everything else is dropped.
const TAGS = [
  ...['p', 'br', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup'],
  ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ol', 'ul', 'li'],
  ...['blockquote', 'pre', 'code', 'a', 'img'],
];
const TAGS_WITHOUT_CONTENT = ['br', 'img'];

// Tags whose content is dropped too, because it is not text for readers.
const TAGS_WITH_HIDDEN_CONTENT = [
  ...['script', 'style', 'textarea', 'option', 'noscript', 'iframe', 'title'],
];

// `xss` takes minutes for a tag with tens of thousands of attributes, and
// browsers fail on very deep markup. No real post comes near these limits.
const MAX_SPACES_IN_TAG = 200;
const MAX_DEPTH = 1000;

const filterClasses = (value: string) =>
  value
    .split(/\s+/)
    .filter((name) => /^ql-[\w-]+$/.test(name))
    .join(' ');

const filterStyles = (value: string) =>
  value
    .split(';')
    .map((style) => {
      const colon = style.indexOf(':');
      const name = style.slice(0, Math.max(colon, 0)).trim().toLowerCase();
      return [name, style.slice(colon + 1).trim()];
    })
    .filter(([name, value]) =>
      STYLES.get(name)?.some((pattern) => pattern.test(value)),
    )
    .map((style) => style.join(':'))
    .join(';');

/** The safe version of an attribute's value, or '' to drop the attribute. */
const filterValue = (tag: string, name: string, value: string) => {
  if (name === 'class') return filterClasses(value);
  if (name === 'style') return filterStyles(value);
  if (tag === 'a' && name === 'href') return LINK.test(value) ? value : '';
  if (tag === 'a' && name === 'target') return value === '_blank' ? value : '';
  if (tag === 'img' && name === 'src') return IMAGE.test(value) ? value : '';
  if (tag === 'img' && name === 'alt') return value;
  if (tag === 'img' && /^(width|height)$/.test(name)) {
    return /^\d+%?$/.test(value) ? value : '';
  }
  return '';
};

const filterAttribute = (tag: string, name: string, rawValue: string) => {
  const value = filterValue(tag, name, friendlyAttrValue(rawValue));
  if (!value) return '';
  // The opened page must not be able to control this one.
  const extra = name === 'target' ? ' rel="noopener noreferrer"' : '';
  return `${name}="${escapeAttrValue(value)}"${extra}`;
};

const createFilter = (tags: string[]) => {
  let depth = 0;
  return new FilterXSS({
    whiteList: Object.fromEntries(tags.map((tag) => [tag, []])),
    stripIgnoreTag: true,
    stripIgnoreTagBody: TAGS_WITH_HIDDEN_CONTENT,
    onTag: (tag, html, { isWhite, isClosing }) => {
      if (!isWhite) return undefined;
      if (isClosing) {
        depth = Math.max(depth - 1, 0);
        return undefined;
      }
      if ((html.match(/\s/g)?.length ?? 0) > MAX_SPACES_IN_TAG) return '';
      if (TAGS_WITHOUT_CONTENT.includes(tag)) return undefined;
      if (depth >= MAX_DEPTH) return '';
      depth += 1;
      return undefined;
    },
    onTagAttr: filterAttribute,
  });
};

export const sanitizeUserHtml = (html: string) =>
  createFilter(TAGS).process(html);

/** Text only, still HTML-escaped. Blocks and line breaks become spaces. */
export const htmlToText = (html: string) =>
  createFilter([])
    .process(
      html.replace(/<br\s*\/?>|<\/(p|h[1-6]|li|blockquote|pre)>/gi, ' $&'),
    )
    .replace(/\s+/g, ' ')
    .trim();
