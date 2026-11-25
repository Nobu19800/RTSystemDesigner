export type IdlDefinition = { name: string; file: string; kind: 'data' | 'service' };

export function readIdl(source: string, file: string): IdlDefinition[] {
  const tokens = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:(?:\\.)|[^"\\])*"|^\s*#[^\n]*/gm, ' ')
    .match(/[A-Za-z_]\w*|[{};:]/g) ?? [];
  const scopes: Array<string | undefined> = [];
  const result: IdlDefinition[] = [];
  let pending: string | undefined;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const name = tokens[i + 1];
    const body = tokens[i + 2];
    if (token === '{') {
      scopes.push(pending);
      pending = undefined;
    } else if (token === '}') {
      scopes.pop();
    } else if (token === ';') {
      pending = undefined;
    } else if (name && (body === '{' || (token === 'interface' && body === ':'))) {
      if (['module', 'interface', 'struct', 'enum', 'union', 'valuetype'].includes(token)) {
        pending = name;
        if (token !== 'module') {
          result.push({ name: [...scopes.filter(Boolean), name].join('::'), file, kind: token === 'interface' ? 'service' : 'data' });
        }
      }
    }
  }
  return result;
}
