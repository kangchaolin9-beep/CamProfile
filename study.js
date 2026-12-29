'use strict';
const C=require('./cam');
const image=require('./render');
const fs=require('node:fs'),path=require('node:path');
function save(file,s){
  fs.writeFileSync(path.join(__dirname,file),s.trimEnd().replace(/\r/g,'')+'\n');
}
const r=C.analyze();
save('profile.dxf',C.dxf(r));
save('cycle.csv',C.csv(r));
save('cam.svg',image.sheet(r));
const sweep=['law,base_mm,roller_mm,lift_mm,peak_pressure_deg,peak_speed_mm_s,peak_acceleration_m_s2,min_convex_pitch_radius_mm,local_margin_mm,interference,within_limit'];
for(const base of [12,16,20,24,28,32,36,40,48,56,64]){
  for(const result of C.compare({...C.defaults,base})){
    const {p,best,rho,margin,interference,within}=result;
    const metrics=[Math.abs(best.pressure.pressure),Math.abs(best.speed.speed),Math.abs(best.acc.acc),rho,margin];
    sweep.push([p.law,base,p.roller,p.lift,...metrics.map(v=>+v.toFixed(6)),+!!interference,+within].join(','));
  }
}
save('base-study.csv',sweep.join('\n'));
console.log('Profile vertices',r.samples.length,'| base and law pairs',sweep.length-1);
