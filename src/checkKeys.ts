import { visit } from 'jsonc-parser';

export const checkKeys = (input: string): string => {
  const objects: Set<string>[] = [];

  visit(input, {
    onObjectBegin() {
      objects.push(new Set());
    },
    onObjectProperty(key) {
      const keys = objects.at(-1);

      if (keys?.has(key) === true) {
        throw new Error('Repeated JSON key');
      }

      keys?.add(key);
    },
    onObjectEnd() {
      objects.pop();
    },
  });

  return input;
};
