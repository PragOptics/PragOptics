// EVERY FILE OF THE SITE IS READ AS THE BROWSER READS IT (2026-12-26): as a module, whole, before any of it runs. A name declared twice in one file, an import
// beside a function of the same name for one, stops the file and with it the page ("PragOptics did not finish loading"), and no other check here read the
// large files that way.  node --test tests/modules-parse.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const READ = `const vm=require('vm'),fs=require('fs'),path=require('path'),bad=[];let n=0;const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){const f=path.join(d,e.name);if(e.isDirectory())walk(f);else if(/\\.m?js$/.test(e.name)){n++;try{new vm.SourceTextModule(fs.readFileSync(f,'utf8'),{identifier:f});}catch(x){bad.push(f+': '+x.message);}}}};walk(process.argv[1]);process.stdout.write(JSON.stringify({n,bad}));`;
const readAll = dir => JSON.parse(execFileSync(process.execPath, ['--experimental-vm-modules', '--no-warnings', '-e', READ, dir], { encoding: 'utf8', maxBuffer: 1 << 26 }));

test('each module of the site is one the browser takes', () => { const r = readAll(fileURLToPath(new URL('../src', import.meta.url))); assert.ok(r.n > 60, `${r.n} files read`); assert.deepEqual(r.bad, []); });
