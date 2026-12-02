import {DatabaseSync} from 'node:sqlite';
import {mkdirSync, readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {spawn} from 'node:child_process';
import {createReadStream} from 'node:fs';
import {stat} from 'node:fs/promises';

await import('./src/build.mjs');
const {default: worker} = await import('./dist/server/index.js');
const dataDirectory = new URL('./data/',import.meta.url);
mkdirSync(dataDirectory,{recursive:true});
const db = new DatabaseSync(fileURLToPath(new URL('rooms.sqlite',dataDirectory)));
db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
const migrations = new URL('./migrations/',import.meta.url);
db.exec('BEGIN IMMEDIATE');
try {
  db.exec('CREATE TABLE IF NOT EXISTS local_migrations (filename TEXT PRIMARY KEY)');
  const find = db.prepare('SELECT 1 FROM local_migrations WHERE filename = ?');
  const record = db.prepare('INSERT INTO local_migrations VALUES (?)');
  for (const filename of readdirSync(migrations).filter(name => name.endsWith('.sql')).sort()) {
    if (find.get(filename)) continue;
    db.exec(readFileSync(new URL(filename,migrations),'utf8'));
    record.run(filename);
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}
const env = {
  DB: {
    prepare(sql) {
      const statement = db.prepare(sql);
      return {bind(...values) {
        return {
          first: async () => statement.get(...values),
          all: async () => ({results:statement.all(...values)}),
          run: async () => statement.run(...values),
        };
      }};
    },
    batch: async statements => Promise.all(statements.map(statement => statement.all())),
  },
  ASSETS: {
    async fetch(request) {
      const destination = new URL('./vendor' + new URL(request.url).pathname,import.meta.url);
      try { if (!(await stat(destination)).isFile()) return new Response(null,{status:404}); }
      catch { return new Response(null,{status:404}); }
      const body = request.method === 'HEAD' ? null : Readable.toWeb(createReadStream(destination));
      return new Response(body,{headers:{'Content-Type':destination.pathname.endsWith('.webp') ? 'image/webp' : 'image/jpeg','Cache-Control':'public, max-age=86400'}});
    },
  },
};
const listenPort = Number(process.env.PORT ?? 8787);
const server = createServer(async (req,res) => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  try {
    const url = new URL(req.url,origin);
    if (url.origin !== origin) { res.writeHead(400).end(); return; }
    const body = ['GET','HEAD'].includes(req.method) ? undefined : Readable.toWeb(req);
    const request = new Request(url,{method:req.method,headers:req.headers,body,duplex:body?'half':undefined});
    const response = await worker.fetch(request,env);
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Local server error');
  }
});
server.listen(listenPort,'127.0.0.1',() => {
  const url = 'http://127.0.0.1:' + server.address().port;
  console.log('Raise a Jellycat is running at ' + url);
  if (!process.argv.includes('--open')) return;
  const opener = {darwin:['open',url],win32:['rundll32.exe','url.dll,FileProtocolHandler',url],linux:['xdg-open',url]}[process.platform];
  if (opener) {
    const child = spawn(opener[0],opener.slice(1),{stdio:'ignore'});
    child.on('error',() => console.log('Open the address above in your browser.'));
    child.unref();
  }
});
