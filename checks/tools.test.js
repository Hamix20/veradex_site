import test from 'node:test'
import assert from 'node:assert/strict'
import {lotSize,sessionAt} from '../src/gold/tools.js'

test('lot size never exceeds the chosen risk',()=>{
  assert.deepEqual(lotSize({balance:10000,risk:1,stop:5,ratio:2}),{money:100,lots:.2,loss:100,profit:200})
  assert.equal(lotSize({balance:1000,risk:.5,stop:10,ratio:1}).lots,0)
  for(let balance=500;balance<60000;balance+=1370)for(const risk of [.3,1,2.7])for(const stop of [1.5,7,28]){
    const r=lotSize({balance,risk,stop,ratio:2})
    assert.ok(r.loss<=r.money+1e-6&&r.money-r.loss<stop+1e-6)
  }
})
test('sessions follow local time, daylight saving and weekends',()=>{
  const london=iso=>sessionAt(new Date(iso),'Europe/London',8,17)
  assert.deepEqual([london('2026-01-14T08:00Z').open,london('2026-07-15T07:00Z').open],[true,true])
  assert.equal(london('2026-01-14T17:00Z').open,false)
  assert.equal(london('2026-01-14T16:15Z').left,45)
  assert.equal(london('2026-01-16T18:00Z').left,62*60)   // Friday evening to Monday 08:00
  assert.equal(london('2026-01-18T20:00Z').left,12*60)
  assert.equal(sessionAt(new Date('2026-01-14T23:30Z'),'Asia/Tokyo',9,18).left,30)
})
