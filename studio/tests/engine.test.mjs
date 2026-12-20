import {test} from 'node:test';import assert from 'node:assert/strict';import {compare,plan,planDelta,impact,selectTitles,gate,resolve} from '../engine.mjs';import {specs,changeReport} from '../runner.mjs';
const src=specs();const clone=structuredClone;
test('original plan inventory 37',()=>assert.equal(Object.entries(src).reduce((n,[s,v])=>n+plan(v,s).length,0),37));
test('revised plan inventory 43',()=>assert.equal(changeReport().afterTests,43));
test('identical spec unchanged',()=>assert.deepEqual(compare(src.catalog,clone(src.catalog),'catalog'),[]));
test('description-only edits are ignored',()=>{let b=clone(src.catalog);b.paths['/products'].get.description='new description';assert.equal(compare(src.catalog,b,'catalog').length,0)});
test('ref schema property title is not ignored',()=>{let b=clone(src.catalog);b.components.schemas.Product.properties.title={type:'string'};assert.equal(compare(src.catalog,b,'catalog').length,3)});
test('changed example regenerates plan inputs',()=>{let b=clone(src.catalog);b.components.schemas.NewProduct.properties.price.example=99;assert(compare(src.catalog,b,'catalog').some(c=>c.operation==='POST /products'));assert.equal(plan(b).find(c=>c.operation==='POST /products'&&c.scenario==='success').body.price,99)});
test('removed endpoint is breaking',()=>{let b=clone(src.customer);delete b.paths['/customers/{id}'];assert.equal(compare(src.customer,b,'customer')[0].risk,'breaking')});
test('unknown keyword is rejected',()=>{let b=clone(src.order);b.components.schemas.NewOrder.oneOf=[];assert.throws(()=>plan(b),/Unsupported/)});
test('external and recursive refs rejected',()=>{assert.throws(()=>resolve({openapi:'3.1.0',paths:{},x:{$ref:'https://example.com'}}));assert.throws(()=>resolve({openapi:'3.1.0',paths:{},x:{$ref:'#/x'}}))});
test('catalog impact includes order, not unrelated customer',()=>assert.deepEqual(impact([{service:'catalog'}]).affected,['catalog','order']));
test('transitive impact and cycle terminate',()=>assert.deepEqual(impact([{service:'A'}],{A:['C'],B:['A'],C:['B']}).affected,['A','B','C']));
test('order changes include all consumer and provider contracts',()=>assert.equal(selectTitles(['[contract] consumer :: catalog mock','[api] customer GET','[api] order GET'],['order']).length,2));
test('invalid execution cannot pass a gate',()=>assert.equal(gate({reportOk:false,tests:[]}), 'INVALID'));
test('partial success cannot authorize release',()=>assert.match(gate({reportOk:true,exitCode:0,tests:[{status:'passed'}]},{selected:true}),/PARTIAL/));
test('fault surviving suite is reported clearly',()=>assert.equal(gate({reportOk:true,exitCode:0,tests:[{status:'passed'}]},{fault:true}),'FAULT NOT OBSERVED'));

test('test plan delta reconciles additions and removals',()=>{const d=planDelta(src.catalog,specs('revised').catalog);assert.equal(d.counts.added-d.counts.removed,plan(specs('revised').catalog).length-plan(src.catalog).length);assert(d.counts.updated>0);});
