'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const C=require('./cam'),A=require('./render');
const p=C.defaults,r=C.analyze(p);
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<=e,`${a} vs ${b}`);
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8').replace(/\r/g,'').trim();
test('three laws have zero end velocity and acceleration',()=>{
  for(const law of Object.keys(C.names)){
    for(const u of [0,1]){
      const [s,v,a,j]=C.law(law,u);
      near(s,u);near(v,0);near(a,0);
      if(law==='poly7')near(j,0);else assert.ok(Math.abs(j)>30);
    }
    near(C.law(law,.5)[0],.5);
  }
});
test('analytic derivatives through jerk match finite differences',()=>{
  const h=1e-5;
  for(const law of Object.keys(C.names)){
    for(let i=1;i<100;i++){
      const u=i/100,a=C.law(law,u-h),b=C.law(law,u+h),f=C.law(law,u);
      for(let j=0;j<3;j++)near((b[j]-a[j])/(2*h),f[j+1],2e-5);
    }
  }
});
test('cyclic schedule, dwells and zero-length dwells',()=>{
  for(const [deg,s,q] of [[0,0,0],[55,12,0],[110,24,1],[165,24,2],
    [227.5,12,2],[290,0,3],[-10,0,3],[360,0,0]]){
    const u=C.pose(p,deg);near(u.s,s);assert.equal(u.phase,q);
  }
  const z=C.parameters({rise:180,fall:180,high:0});
  assert.equal(C.pose(z,180).phase,2);near(C.pose(z,180).s,z.lift);
  near(C.pose(z,360).s,0);
});
test('roller offset is normal to the pitch curve and returns to the guide line',()=>{
  for(const {p,samples} of C.compare(C.defaults))for(const q of samples){
    const a=q.angle*C.rad,sn=Math.sin(a),cs=Math.cos(a);
    const dx=q.d*sn+q.R*cs,dy=q.d*cs-q.R*sn;
    near(q.nx*dx+q.ny*dy,0);
    near(Math.hypot(q.cx-q.x,q.cy-q.y),p.roller);
    near(q.cx*cs-q.cy*sn,0);near(q.cy*cs+q.cx*sn,q.R);
    near(q.x*cs-q.y*sn,q.contactX);near(q.y*cs+q.x*sn,q.contactY);
    near(Math.hypot(q.contactX,q.contactY-q.R),p.roller);
    near(Math.tan(q.pressure*C.rad),q.d/q.R);
    assert.ok(Math.hypot(q.x,q.y)>=p.base-1e-8);
  }
});
test('convex curvature and offset factor agree with local chord derivatives',()=>{
  for(let a=.5;a<360;a+=1){
    const h=.004;
    const s=C.pose(p,a),u=C.pose(p,a-h),v=C.pose(p,a+h);
    const distance=(i,j)=>Math.hypot(i.cx-j.cx,i.cy-j.cy);
    const cross=(s.cy-u.cy)*(v.cx-u.cx)-(s.cx-u.cx)*(v.cy-u.cy);
    const k=2*cross/(distance(u,s)*distance(s,v)*distance(u,v));
    near(s.kappa,k,5e-7);
    near(Math.hypot(u.x-v.x,u.y-v.y)/distance(u,v),s.jac,1e-6);
  }
});
test('dwell arcs match the base and raised radii',()=>{
  for(const a of [122,300]){
    const s=C.pose(p,a);
    near(s.d,0);near(s.d2,0);near(s.kappa,1/s.R);
    near(Math.hypot(s.x,s.y),p.base+s.s);near(s.pressure,0);
  }
});
test('speed, acceleration and jerk scale with input rpm',()=>{
  const q=C.pose(p,31),b=C.pose({...p,rpm:180},31);
  for(const k of ['cx','cy','x','y','kappa','pressure'])near(q[k],b[k]);
  near(q.speed*2,b.speed);near(q.acc*4,b.acc);near(q.jerk*8,b.jerk);
  near(r.best.speed.speed,1.875*p.lift/(p.rise*C.rad)*p.rpm*Math.PI/30);
});
test('geometric warnings stop the DXF export while retaining diagnosis',()=>{
  const bad=C.analyze(C.presets.sharp);
  assert.ok(bad.margin<0&&bad.risk&&bad.interference&&!bad.exportable);
  const a=C.pose(bad.p,bad.interference.center),b=C.pose(bad.p,bad.interference.profile);
  assert.ok(Math.hypot(a.cx-b.x,a.cy-b.y)<bad.p.roller);
  assert.throws(()=>C.dxf(bad),RangeError);
  assert.equal(C.csv(bad).split('\n').length,1441);
  const lowLimit=C.analyze({limit:12});
  assert.ok(lowLimit.exportable&&!lowLimit.within);
});
test('doubling sampling density leaves default peak estimates close',()=>{
  const fine=C.analyze({},8);
  assert.ok(r.within&&r.exportable);
  near(r.rho,fine.rho,.001);near(r.best.pressure.pressure,fine.best.pressure.pressure,.001);
  near(r.best.pressure.angle,49);near(r.best.kappa.angle,83);
});
test('invalid parameter sets rejected before export',()=>{
  for(const bad of [{base:-1},{rise:200,high:50,fall:150},{roller:0},{high:1.5},{law:'unknown'},
    {fall:0},{rpm:NaN},{limit:0}]){
    assert.throws(()=>C.analyze(bad),RangeError);
  }
  assert.throws(()=>C.pose(p,Infinity),RangeError);
  assert.throws(()=>C.law('poly5',1.5),RangeError);
});
test('closed DXF polygon contains one vertex per sample',()=>{
  const lines=C.dxf(r).trimEnd().split('\r\n');
  const count=lines.filter(v=>v==='VERTEX').length;
  assert.equal(count,1440);
  assert.ok(lines.join(' ').includes('70 1 0 VERTEX'));
  assert.equal(lines.at(-1),'EOF');
  const coordinates=lines.flatMap((s,i)=>s==='VERTEX'?[[+lines[i+4],+lines[i+6]]]:[]);
  for(let i=0;i<coordinates.length;i++){
    const v=r.samples[i];
    near(v.x,coordinates[i][0],1e-7);near(v.y,coordinates[i][1],1e-7);
  }
});
test('project samples can be regenerated',()=>{
  const clean=s=>s.replace(/\r/g,'').trim();
  assert.equal(read('profile.dxf'),clean(C.dxf(r)));
  assert.equal(read('cycle.csv'),clean(C.csv(r)));
  assert.equal(read('cam.svg'),A.sheet(r));
  assert.ok(!/NaN|Infinity/.test(A.sheet(r)));
  assert.equal(read('base-study.csv').split('\n').length,34);
});
