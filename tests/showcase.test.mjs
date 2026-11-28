import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {join,resolve,dirname} from 'node:path';import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const html=readFileSync(join(root,'index.html'),'utf8');
test('featured and range projects use real captured assets with honest labels',()=>{
 for(const path of ['assets/project-media/kinora.jpg','assets/project-media/quadmates.jpg','assets/project-media/transitops.jpg','assets/project-media/mergerlab.webp'])assert.ok(html.includes(path)&&existsSync(join(root,path)),path);
 assert.match(html,/Captured from the running prototype/);
 assert.match(html,/Synthetic corridor, not live transit data/);
 assert.match(html,/Status: private prototype/);
 assert.match(html,/Source code is private/);
});
