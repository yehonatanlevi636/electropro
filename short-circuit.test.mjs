import assert from 'node:assert/strict';
import {calculateShortCircuit as calc} from './short-circuit.mjs';
const a={voltage:400,lossKW:14,transformerKVA:1600,ukPercent:6,material:'copper',lengthM:21,parallel:7,areaMM2:240};
const b={voltage:400,lossKW:10.5,transformerKVA:1000,ukPercent:6,material:'aluminum',lengthM:45,parallel:1,areaMM2:150};
for(const [input,ik,peak] of [[a,41.064758188557626,92.163294511849045],[b,15.885132679010839,24.887303782758284]]){const r=calc(input);assert.ok(Math.abs(r.ik-ik)<1e-9);assert.ok(Math.abs(r.peak-peak)<1e-9);}
for(const change of [{voltage:230},{parallel:0},{parallel:1.5},{areaMM2:0},{transformerKVA:0},{lossKW:1000},{material:'invalid'},{lengthM:-1}])assert.throws(()=>calc({...a,...change}),RangeError);
console.log('Short-circuit Excel parity and invalid-input tests passed');
