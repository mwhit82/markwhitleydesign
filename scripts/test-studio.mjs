import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseMeta, validate} from '../lib/studio/report.ts';

const filename='funnel_events_by_surface_2025-12-01_to_2025-12-29.csv';
const csv='Surface,Reach,Clicks,Conversions,App adds to wishlist\r\nAll,"1,202",50,11,2\r\nStore,750,25,8,1\r\nSearch,501,25,3,1';
test('Meta surface export preserves unique totals and handles quoted numbers',()=>{
  const report=parseMeta(filename,csv);
  assert.equal(report.rows[0].reach,1202);
  assert.equal(report.rows[2].conversions,3);
  assert.equal(report.from,'2025-12-01');
});
test('Reports preserve a true zero',()=>assert.equal(parseMeta(filename,csv.split('\r')[0]+'\nAll,0,0,0,0').rows[0].clicks,0));
test('Invalid dates, exports, negative counts and duplicate sources fail closed',()=>{
  assert.throws(()=>parseMeta(filename.replace('12-01','02-31'),csv));
  assert.throws(()=>parseMeta(filename.replace('12-01','12-30'),csv));
  for(const bad of ['','unrelated,export',csv.replace('All','Total'),csv.replace('750','-1'),csv.replace('750',''),csv.replace('Search','Store'),csv.replace('Search','=cmd')])
    assert.throws(()=>parseMeta(filename,bad));
});
test('Only aggregate fields survive validation',()=>{
 const r=parseMeta(filename,csv);
 assert.deepEqual(validate({...r,extra:true,rows:r.rows.map(row=>({...row,player:'ignored'}))}),r);
});
test('Unity accepts missing values and rejects invalid counts',()=>{
 const r={source:'unity',hours:24,requests:null,kib:0.2,allocations:0};
 assert.deepEqual(validate({...r,unexpected:'discard'}),r);
 for(const patch of [{hours:2},{requests:-1},{requests:2.5},{kib:'2'},{kib:Infinity}])assert.throws(()=>validate({...r,...patch}));
});
