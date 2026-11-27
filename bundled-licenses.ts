import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

function packageDirectory(id: string): string | undefined {
  const path = id.split('?')[0].replaceAll('\\', '/');
  const marker = '/node_modules/';
  const start = path.lastIndexOf(marker);
  if (start < 0) return undefined;
  const parts = path.slice(start + marker.length).split('/');
  const name = parts[0];
  if (!name || name.startsWith('.') || (name.startsWith('@') && !parts[1])) {
    return undefined;
  }
  return path.slice(0, start + marker.length) +
    parts.slice(0, name.startsWith('@') ? 2 : 1).join('/');
}

export function bundledLicenses(): Plugin {
  return {
    name: 'bundled-licenses',
    apply: 'build',
    generateBundle(_options, bundle) {
      const packages = new Set<string>();
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        for (const id of output.moduleIds) {
          const directory = packageDirectory(id);
          if (directory) packages.add(directory);
        }
      }

      const notices = [...packages].map(directory => {
        const { name, version, license } = JSON.parse(
          readFileSync(join(directory, 'package.json'), 'utf8'),
        );
        const files = readdirSync(directory, { withFileTypes: true })
          .filter(file => file.isFile() && /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(file.name))
          .map(file => file.name)
          .sort();
        if (!files.some(file => /^(licen[cs]e|copying)/i.test(file))) {
          this.error(`No license text found for bundled package ${name}@${version}`);
        }
        const originals = files.map(file =>
          `--- ${file} ---\n${readFileSync(join(directory, file), 'utf8').trimEnd()}`,
        );
        return `${name}@${version} (${license ?? 'see license text'})\n\n${originals.join('\n\n')}`;
      }).sort();

      this.emitFile({
        type: 'asset',
        fileName: 'THIRD-PARTY-LICENSES.txt',
        source: `Third-party notices for the RTSystemDesigner bundle\n\n${notices.join('\n\n============================================================\n\n')}\n`,
      });
    },
  };
}
