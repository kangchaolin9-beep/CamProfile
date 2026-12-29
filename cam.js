/* In-line radial cam with a translating roller. Lengths in mm.
   The physical cam rotates CCW. The cam-fixed pitch curve runs clockwise.
   The law derivatives are with respect to u, then radians, then seconds. */
(function(root){
  'use strict';
  const rad=Math.PI/180,tau=2*Math.PI;
  const names={cycloid:'摆线',poly5:'3-4-5 多项式',poly7:'4-5-6-7 多项式'};
  const phases=['推程','远休止','回程','近休止'];
  const defaults=Object.freeze({base:32,roller:8,lift:24,rise:110,high:55,fall:125,
    rpm:90,limit:30,law:'poly5'});
  const presets={
    feeder:defaults,
    smooth:{...defaults,law:'poly7',rise:125,fall:135,high:40,rpm:140},
    sharp:{...defaults,base:15,roller:14,lift:32,rise:42,high:60,fall:128,law:'cycloid'}
  };
  function parameters(overrides={}){
    const p={...defaults,...overrides};
    const ranges={base:[5,150],roller:[1,35],lift:[1,90],rise:[15,340],fall:[15,340],
      high:[0,330],rpm:[1,1200],limit:[5,75]};
    for(const [key,[lo,hi]] of Object.entries(ranges)){
      const v=p[key];
      if(!Number.isFinite(v)||v<lo||v>hi)throw new RangeError(`参数 ${key} 应在 ${lo}～${hi} 之间`);
    }
    if(![p.rise,p.high,p.fall].every(Number.isInteger))throw new RangeError('分度角请使用整数度');
    if(p.rise+p.high+p.fall>360)throw new RangeError('推程、远休止和回程角之和超过 360°');
    if(!Object.hasOwn(names,p.law))throw new RangeError('请选择运动规律');
    return p;
  }
  function law(key,u){
    if(!Number.isFinite(u)||u<0||u>1)throw new RangeError('归一化进程须在 0～1 之间');
    if(key==='cycloid')return [u-Math.sin(tau*u)/tau,1-Math.cos(tau*u),
      tau*Math.sin(tau*u),tau*tau*Math.cos(tau*u)];
    if(key==='poly5')return [u**3*(10+u*(-15+6*u)),30*u*u*(1-u)**2,
      60*u*(1-u)*(1-2*u),60-360*u+360*u*u];
    if(key==='poly7')return [u**4*(35+u*(-84+u*(70-20*u))),140*u**3*(1-u)**3,
      420*u*u*(1-u)**2*(1-2*u),840*u*(1-u)*(1-5*u+5*u*u)];
    throw new RangeError('未知运动规律');
  }
  function pose(p,deg){
    if(!Number.isFinite(deg))throw new RangeError('请输入有限角度');
    const angle=deg-360*Math.floor(deg/360),theta=angle*rad;
    const b=p.rise+p.high;
    const phase=angle<p.rise?0:angle<b?1:angle<b+p.fall?2:3;
    let s=phase===1?p.lift:0,d=0,d2=0,d3=0;
    if(phase===0||phase===2){
      const rise=phase===0;
      const span=rise?p.rise:p.fall;
      const beta=span*rad;
      const u=(angle-(rise?0:b))/span;
      const [f,f1,f2,f3]=law(p.law,u);
      const signed=rise?p.lift:-p.lift;
      s=rise?p.lift*f:p.lift*(1-f);
      d=signed*f1/beta;d2=signed*f2/beta**2;d3=signed*f3/beta**3;
    }
    const R=p.base+p.roller+s,sn=Math.sin(theta),cs=Math.cos(theta);
    const speed=Math.hypot(R,d);
    const cx=R*sn,cy=R*cs;
    const nx=(R*sn-d*cs)/speed,ny=(R*cs+d*sn)/speed;
    const x=cx-p.roller*nx,y=cy-p.roller*ny;
    const pressure=Math.atan2(d,R)/rad;
    const kappa=(R*R+2*d*d-R*d2)/speed**3;
    const jac=1-p.roller*kappa;
    const omega=p.rpm*tau/60;
    return {angle,phase,s,d,d2,d3,R,cx,cy,nx,ny,x,y,pressure,kappa,jac,
      speed:d*omega,acc:d2*omega**2/1000,jerk:d3*omega**3/1000,
      // Transform the offset point into the stationary follower frame.
      contactX:p.roller*d/speed,contactY:R-p.roller*R/speed};
  }
  function extrema(samples){
    const best={pressure:samples[0],speed:samples[0],acc:samples[0],kappa:samples[0]};
    for(const s of samples){
      for(const k of ['pressure','speed','acc'])if(Math.abs(s[k])>Math.abs(best[k][k]))best[k]=s;
      if(s.kappa>best.kappa.kappa)best.kappa=s;
    }
    return best;
  }
  // Detect a sampled roller intruding into a different location of the offset.
  // This supplements the signed, local curvature check. Gaps between samples
  // remain unresolved and must not be interpreted as machining clearance.
  function overlap(samples,r){
    const threshold=(r-1e-7)**2;
    for(let i=0;i<samples.length;i++){
      const {cx,cy}=samples[i];
      for(let j=0;j<samples.length;j++){
        if(j===i)continue;
        const dx=cx-samples[j].x;
        if(Math.abs(dx)>r)continue;
        const dy=cy-samples[j].y;
        if(dx*dx+dy*dy<threshold)return {center:samples[i].angle,profile:samples[j].angle};
      }
    }
    return null;
  }
  function analyze(settings={},resolution=4){
    const p=parameters(settings);
    if(![1,2,4,8].includes(resolution))throw new RangeError('每度采样数应为 1、2、4 或 8');
    const samples=Array.from({length:360*resolution},(_,i)=>pose(p,i/resolution));
    const best=extrema(samples);
    const rho=1/best.kappa.kappa;
    const margin=rho-p.roller;
    const risk=margin<=1e-8;
    const interference=overlap(samples,p.roller);
    const exportable=!risk&&!interference;
    return {p,samples,resolution,best,rho,margin,risk,interference,exportable,
      within:Math.abs(best.pressure.pressure)<=p.limit+1e-9};
  }
  function compare(p){
    return Object.keys(names).map(lawName=>analyze({...p,law:lawName}));
  }
  function dxf(result){
    if(!result.exportable)throw new RangeError('当前轮廓存在曲率或滚子干涉风险，已停用 DXF');
    const lines=['999','CamProfile - 1 drawing unit = 1 mm - sampled curve',
      '0','SECTION','2','HEADER','9','$ACADVER','1','AC1009','0','ENDSEC',
      '0','SECTION','2','ENTITIES','0','POLYLINE','8','0','66','1','10','0.0','20','0.0','30','0.0','70','1'];
    for(const {x,y} of result.samples)
      lines.push('0','VERTEX','8','0','10',x.toFixed(7),'20',y.toFixed(7),'30','0.0');
    lines.push('0','SEQEND','8','0','0','ENDSEC','0','EOF','');
    return lines.join('\r\n');
  }
  function csv(result){
    const h='cam_deg,stage,lift_mm,velocity_mm_s,acceleration_m_s2,jerk_m_s3,pressure_deg,pitch_x_mm,pitch_y_mm,profile_x_mm,profile_y_mm,kappa_per_mm,offset_factor,geometry_ok';
    return [h,...result.samples.map(q=>[q.angle,phases[q.phase],q.s,q.speed,q.acc,q.jerk,q.pressure,
      q.cx,q.cy,q.x,q.y,q.kappa,q.jac,+result.exportable].map(v=>typeof v==='number'?+v.toFixed(9):v).join(','))].join('\r\n');
  }
  const api={rad,names,phases,defaults,presets,parameters,law,pose,analyze,compare,dxf,csv};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.Cam=api;
})(globalThis);
