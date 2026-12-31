/** Print a value the way you would write it in TypeScript, breaking lines at `width`. */
export function format(value: unknown, width = 64, indent = 0): string {
  const flat = inline(value);
  if (flat.length + indent <= width || typeof value !== 'object' || value === null) return flat;
  if (value instanceof Date) return flat;
  if (!Array.isArray(value) && entries(value).length === 1) {
    const [key, item] = entries(value)[0]!;
    return `{ ${key}: ${format(item, width, indent)} }`; // one key: no line of its own
  }
  const pad = ' '.repeat(indent + 2);
  const parts = Array.isArray(value)
    ? value.map((item) => pad + format(item, width, indent + 2))
    : entries(value).map(([key, item]) => {
        const text = format(item, width - key.length - 2, indent + 2);
        return `${pad}${key}: ${text}`;
      });
  const [open, close] = Array.isArray(value) ? '[]' : '{}';
  return `${open}\n${parts.join(',\n')},\n${' '.repeat(indent)}${close}`;
}

const entries = (value: object) => Object.entries(value).filter(([, item]) => item !== undefined);

function inline(value: unknown): string {
  if (value instanceof Date)
    return `new Date('${value.toISOString().replace('T00:00:00.000Z', '')}')`;
  if (typeof value === 'string') return `'${value.replaceAll("'", "\\'")}'`;
  if (typeof value === 'bigint') return `${String(value)}n`;
  if (Array.isArray(value)) return `[${value.map(inline).join(', ')}]`;
  if (typeof value === 'object' && value !== null) {
    const parts = entries(value).map(([key, item]) => `${key}: ${inline(item)}`);
    return parts.length > 0 ? `{ ${parts.join(', ')} }` : '{}';
  }
  return String(value);
}
