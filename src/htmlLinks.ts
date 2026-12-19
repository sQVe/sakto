import { Tokenizer } from 'parse5';

export const external = (url: string): boolean => /^(?:https?:|mailto:|tel:|#)/iu.test(url);

const attributes = new Set([
  'href',
  'src',
  'xlink:href',
  'data',
  'poster',
  'action',
  'formaction',
  'cite',
  'background',
  'longdesc',
  'usemap',
  'manifest',
  'ping',
  'srcdoc',
  'style',
]);

const localAttribute = ({ name, value }: { name: string; value: string }) => {
  if (name === 'srcset' || name === 'imagesrcset') {
    const candidates = value.split(',');

    return candidates.some((candidate) => !external(candidate.trim()));
  }

  return attributes.has(name) && !external(value.trim());
};

const ignore = () => undefined;

export const htmlLinks = (raw: string, entry: boolean): string[] | undefined => {
  const links: string[] = [];
  const rejected: string[] = [];
  let text = '';

  const tokenizer = new Tokenizer(
    {},
    {
      onComment: ignore,
      onDoctype: ignore,
      onEof: ignore,
      onNullCharacter: ignore,
      onEndTag: ignore,
      onCharacter(token) {
        text += token.chars;
      },
      onWhitespaceCharacter(token) {
        text += token.chars;
      },
      onStartTag({ tagName, attrs }) {
        if (tagName === 'style' || tagName === 'meta') {
          rejected.push(tagName);
        }

        for (const attribute of attrs.filter(localAttribute)) {
          if (!entry && tagName === 'a' && attribute.name === 'href') {
            links.push(attribute.value.trim());
          } else {
            rejected.push(tagName);
          }
        }
      },
    },
  );

  tokenizer.write(raw, true);

  if (rejected.length > 0 || /\]\s*\(/u.test(text)) {
    return undefined;
  }

  return links;
};
