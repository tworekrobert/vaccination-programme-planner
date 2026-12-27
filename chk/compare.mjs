import fs from 'node:fs'; import { PNG } from 'pngjs'; import pixelmatch from 'pixelmatch';
for (const f of fs.readdirSync('old')) {
  const [a, b] = ['old', 'new'].map((d) => PNG.sync.read(fs.readFileSync(`${d}/${f}`)));
  console.log('screen', f, a.width === b.width && a.height === b.height ? pixelmatch(a.data, b.data, null, a.width, a.height) + ' px differ' : `size ${a.width}x${a.height} vs ${b.width}x${b.height}`);
}
