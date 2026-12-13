import test from 'node:test';import assert from 'node:assert/strict';
import {moduleUrl} from './rally-test-loader.mjs';
import {resolve} from 'node:path';
const {browseRequest}=await import(await moduleUrl(resolve('lib/rally/browse.ts')));
test('central boards include all 816 legacy and day boards; filters select exact existing keys',()=>{
 const all=browseRequest(new URLSearchParams());assert.equal(all.keys.length,816);assert.equal(new Set(all.keys).size,816);assert.ok(all.keys.includes('rally:v2:forest:clear:forward'));
 const one=browseRequest(new URLSearchParams('stage=alpine&weather=snow&reverse=true&timeOfDay=night&car=2&track=1&search=Mark'));assert.equal(one.keys.length,1);assert.equal(one.keys[0],'rally:v2:alpine:snow:reverse:night:car2');assert.equal(one.search,'mark');
 for(const query of ['stage=oops','weather=thunder','reverse=1','timeOfDay=noon','car=99','cursor=-1:0','cursor=295:0','cursor=0:20000000'])assert.equal(browseRequest(new URLSearchParams(query)),null,query);
 const next=browseRequest(new URLSearchParams('cursor=2000'));assert.equal(next.board,0);assert.equal(next.offset,2000);
});

test("V2 board filters share no keys or special events with Classic",()=>{
 const boards=browseRequest(new URLSearchParams("edition=v2"));
 assert.ok(boards.keys.length>0 && boards.keys.every(k=>k.startsWith("rally2:")));
 assert.deepEqual([...new Set(boards.selections.map(s=>s.stage))].sort(),['alpine','desert','forest','mountain']);
 for(const arg of ['edition=unknown','edition=v2&stage=kart','edition=v2&car=9','edition=v2&laps=3'])assert.equal(browseRequest(new URLSearchParams(arg)),null);
});
