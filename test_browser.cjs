const assert = require('node:assert/strict');
const fs = require('node:fs');
const { unitsFor, visibleRecords, renderUnit, esc, matchesUnit } = require('./app.js');
const data = JSON.parse(fs.readFileSync(__dirname + '/data.json'));
const totals = {};
for (const kind of ['interaction','main']) for (const phase of ['pre','post']) {
  const records = data.datasets[kind][phase].records;
  assert.equal(records.length,196);
  const units = records.flatMap(r=>unitsFor(r,kind));
  totals[kind+' '+phase] = {records:records.length,units:units.length,discussed:units.filter(u=>u.discussed==='yes').length};
  for (const u of units) {
    const html = renderUnit(u,kind);
    assert(!html.includes('[object Object]'));
    assert(!html.includes('undefined'));
    assert(!html.includes('primary_classification'));
    if (kind==='interaction') {
      assert.equal(new Set(u._slots.map(x=>JSON.stringify([...x.features].sort()))).size,1);
    }
  }
  const filters = {kind,phase,task:'racial_inequality',group:'all',search:'',discussed:'',mechanism:''};
  assert.equal(visibleRecords(records,filters).length,98);
  const discussed=visibleRecords(records,{...filters,discussed:'yes'});
  assert(discussed.every(r=>r.units.every(u=>u.discussed==='yes')));
  const none=visibleRecords(records,{...filters,mechanism:'none'});
  assert(none.every(r=>r.units.every(u=>u.discussed==='yes' && !matchesUnit(u,{mechanism:'present'},kind))));
  for (const group of ['0','1','2']) assert.equal(visibleRecords(records,{...filters,group}).length,{'0':60,'1':13,'2':25}[group]);
}
assert.equal(totals['interaction pre'].units,588);
assert.equal(totals['interaction post'].units,942);
assert.equal(totals['main pre'].units,980);
assert.equal(totals['main post'].units,1441);
assert.equal(totals['interaction post'].discussed,638);
assert.equal(totals['main post'].discussed,1077);
assert(esc('<img src=x onerror="alert(1)">').startsWith('&lt;img'));
console.log('PASS: all four datasets, all units, deduplication, filters and safe rendering.', totals);
