import { mkdir, copyFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const shell = new URL('../dist/public/',import.meta.url);
const runtime = new URL('../dist/private/',import.meta.url);
const {ELECTROPRO_SUPABASE_URL:url = '',ELECTROPRO_SUPABASE_PUBLIC_KEY:publicKey = '',ELECTROPRO_RELEASE:release = 'dev'} = process.env;
if (url || publicKey) {
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey)) {
    throw new Error('Use the hosted Supabase URL and a publishable key.');
  }
}
if (!/^[a-zA-Z0-9.-]{1,40}$/.test(release)) throw Error('Expected an alphanumeric release identifier');
await mkdir(shell,{recursive:true});
await mkdir(runtime,{recursive:true});

const publicFiles = [
  '.nojekyll','index.html','style.css','login.css','login.mjs','access-client.mjs',
  'manifest.webmanifest','icon-192.png','icon-512.png'
];
await Promise.all(publicFiles.map(name=>copyFile(new URL('../'+name,import.meta.url),new URL(name,shell))));
await writeFile(new URL('auth-config.mjs',shell),'export default '+JSON.stringify({url,publicKey})+';\n');
const {readFile} = await import('node:fs/promises');
const worker = await readFile(new URL('../sw.js',import.meta.url),'utf8');
await writeFile(new URL('sw.js',shell),worker.replace(/^(const version = 'v[\d.]+-access)'/m,"$1-"+release+"'"));
await build({
  absWorkingDir:fileURLToPath(new URL('../',import.meta.url)),
  entryPoints:['app.mjs'],
  outfile:fileURLToPath(new URL('workspace.js',runtime)),
  bundle:true,
  format:'esm',
  target:'es2022',
  charset:'utf8',
  legalComments:'inline'
});
