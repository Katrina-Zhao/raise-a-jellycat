import {access, mkdir, readFile, writeFile} from 'node:fs/promises';

const read = name => readFile(new URL(name,import.meta.url),'utf8');
const catalog = JSON.parse(await read('catalog.json'));
const site = await Promise.all([read('index.html'),read('styles.css'),read('app.js')]);
const [html,css,app] = site;
const photoDirectory = new URL('../vendor/photos/',import.meta.url);
const pages = process.argv.includes('--pages');
const preview = pages || process.argv.includes('--preview');

if (!pages) {
  await Promise.all(catalog.map(async toy => {
    for (const extension of ['jpg','webp']) {
      const filename = toy.id + '.' + extension;
      try {
        await access(new URL(filename,photoDirectory));
        toy.image = (preview ? 'vendor/photos/' : '/photos/') + filename;
        break;
      } catch {}
    }
  }));
}

if (preview) {
  const galleryHtml = html.replace('<html lang="en">','<html lang="en" data-gallery-only>')
    .replace(/<link rel="stylesheet"[^>]*>/,
      () => '<style>' + css + '\n' +
        '[data-gallery-only] [data-join],[data-gallery-only] .help{display:none}.gallery-notice{margin:0 0 16px;color:#405c7c}.card{display:block}</style>')
    .replace(/<script type="module"[^>]*><\/script>/,'')
    .replace('<h2>Find your plush</h2>','<h2>Find your plush</h2><p class="gallery-notice">Gallery preview. The full app includes shared rooms, gift activation, and care notes.</p>')
    .replace('</body>',() => '<script>const catalog = ' + JSON.stringify(catalog).replaceAll('<','\\u003c') + ';\n' +
      app.replace(/^import catalog[^\n]+\n/,'') + '\n</script></body>');
  const output = new URL(pages ? '../dist/pages/index.html' : '../Open Preview.html',import.meta.url);
  await mkdir(new URL('.',output),{recursive:true});
  await writeFile(output,galleryHtml);
} else {
  const assets = {
    '/index.html':['text/html; charset=utf-8',html],
    '/styles.css':['text/css; charset=utf-8',css],
    '/app.js':['text/javascript; charset=utf-8',app],
    '/catalog.js':['text/javascript; charset=utf-8','export default ' + JSON.stringify(catalog)],
  };
  const output = new URL('../dist/server/',import.meta.url);
  await mkdir(output,{recursive:true});
  await writeFile(new URL('index.js',output),
    'const catalog = ' + JSON.stringify(catalog) + ';\nconst assets = ' + JSON.stringify(assets) + ';\n' + await read('worker.mjs'));
}
