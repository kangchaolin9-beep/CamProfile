(function(root){
  'use strict';
  const C=typeof module==='object'&&module.exports?require('./cam'):root.Cam;
  const ink='#f5f5ea',faint='#95aeb1',grid='#304852',bg='#142c36',gold='#ffbf69',
    cyan='#72d8d5',pink='#ff948e',green='#c5d991',grey='#78989f';
  const fixed=v=>+v.toFixed(3);
  const write=(s,x,y,col=ink,size=14,anchor='start',bold=500)=>
    `<text x="${fixed(x)}" y="${fixed(y)}" fill="${col}" font-size="${size}" font-weight="${bold}" text-anchor="${anchor}">${s}</text>`;
  const line=(x,y,x2,y2,col=grid,th=1,dash='')=>
    `<line x1="${fixed(x)}" y1="${fixed(y)}" x2="${fixed(x2)}" y2="${fixed(y2)}" stroke="${col}" stroke-width="${th}" stroke-dasharray="${dash||'none'}"/>`;
  const circle=(x,y,r,col,edge=col,sw=1,dash='')=>
    `<circle cx="${fixed(x)}" cy="${fixed(y)}" r="${fixed(r)}" fill="${col}" stroke="${edge}" stroke-width="${sw}" stroke-dasharray="${dash||'none'}"/>`;
  const wrap=(w,content,alt)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 494" role="img" aria-label="${alt}" font-family="Consolas, Arial, Microsoft YaHei, sans-serif"><rect width="${w}" height="494" fill="${bg}"/>${content}</svg>`;
  const cx=221,cy=293;
  function scale(p){
    return Math.min(168/(p.base+p.lift),203/(p.base+p.lift+2*p.roller));
  }
  function roller(r,q){
    const k=scale(r.p),rc=k*r.p.roller,y=cy-q.R*k;
    const xx=cx+q.contactX*k,yy=cy-q.contactY*k;
    const vx=-Math.sin(q.pressure*C.rad),vy=-Math.cos(q.pressure*C.rad);
    const length=Math.min(75,rc+35);
    return [
      `<rect x="${cx-6}" y="36" width="12" height="${y-36}" fill="#b9d1d7" stroke="${bg}"/>`,
      circle(cx,y,rc,cyan,bg,1.2),circle(cx,y,rc*.7,bg,ink,.9),circle(cx,y,Math.max(.9,rc*.27),grey),
      line(cx-length*vx,y-length*vy,cx+length*vx,y+length*vy,'#f4f3d4',1.25,'4 3'),
      circle(xx,yy,4.2,ink,bg,1.5),
      line(cx-26,cy,cx+26,cy,faint,.8),line(cx,cy-26,cx,cy+26,faint,.8),
      write(C.phases[q.phase],22,65,ink,18,'start',600),
      write(q.angle.toFixed(1)+'°',422,65,gold,19,'end',600),
      write('α '+q.pressure.toFixed(2)+'°',423,90,Math.abs(q.pressure)>r.p.limit?pink:cyan,14,'end'),
      write('s '+q.s.toFixed(2)+' mm',22,90,cyan,14)
    ].join('');
  }
  function body(r,q){
    const {p,samples}=r,k=scale(p);
    const out=[write('01   轮廓与滚子',22,28,faint,14),write('逆时针 ↺',422,28,faint,14,'end')];
    for(let i=-8;i<=8;i++){
      out.push(line(cx+24*i,cy-178,cx+24*i,cy+168,grid,.55));
      if(i>=-7&&i<=7)out.push(line(cx-192,cy+24*i,cx+192,cy+24*i,grid,.55));
    }
    out.push(line(cx,42,cx,462,grey,1,'7 5'));
    const points=(a,b)=>samples.map(v=>fixed(v[a]*k)+','+fixed(-v[b]*k)).join(' ');
    out.push(`<g transform="translate(${cx} ${cy})"><g id="disc" transform="rotate(${-q.angle})">
      <polygon fill="${r.exportable?'#e5a75c':'#b35b51'}" stroke="${r.exportable?gold:pink}" stroke-width="2.3" points="${points('x','y')}"/>
      <polygon fill="none" stroke="${cyan}" stroke-width="1.5" stroke-dasharray="6 5" points="${points('cx','cy')}"/>`);
    const rb=p.base*k;
    out.push(circle(0,0,rb,'none','#564530',1.1,'5 3'),circle(0,0,rb*.63,'#9c6d42','none'),
      circle(0,0,rb*.57,bg,'none'),line(0,0,0,-rb,ink,1.6),circle(0,-.79*rb,Math.min(5,rb*.11),bg),
      circle(0,0,Math.min(16,rb*.32),bg,faint,1.2));
    for(const s of samples)if(s.jac<=0)out.push(circle(s.x*k,-s.y*k,1.6,'#ffe8e6','#ed4545',.7));
    out.push('</g></g>');
    const guide=cy-k*(p.base+p.lift+2*p.roller)-20;
    out.push(`<g id="moving">${roller(r,q)}</g>`);
    for(const gx of [cx-20,cx+8]){
      out.push(`<rect x="${gx}" y="${guide-13}" width="12" height="26" fill="#54737a" stroke="${faint}"/>`);
    }
    out.push(line(20,479,43,479,gold,2.4),write('工作轮廓',51,484,ink,12),
      line(139,479,164,479,cyan,1.6,'6 4'),write('理论轮廓',171,484,ink,12),
      circle(262,479,3.4,ink),write('接触点',271,484,ink,12),
      write(r.exportable?'mm':'干涉风险',423,484,r.exportable?faint:pink,13,'end',600));
    return out.join('');
  }
  const start=86,end=513;
  const sx=angle=>start+angle/360*(end-start);
  function graphs(r){
    return [
      ['s','s','mm',gold,r.p.lift],
      ['speed','v','mm/s',cyan,Math.abs(r.best.speed.speed)],
      ['acc','a','m/s²',green,Math.abs(r.best.acc.acc)],
      ['pressure','α','°',pink,Math.max(r.p.limit,Math.abs(r.best.pressure.pressure))]
    ].map(([key,label,unit,color,max],j)=>{
      const center=111+100*j;
      return {key,label,unit,color,center,sy:v=>key==='s'?center+35-70*v/max:center-36*v/max};
    });
  }
  function cursor(r,q){
    const x=sx(q.angle);
    const out=[line(x,58,x,456,'#f8f8e6',1.3,'4 2')];
    for(const a of graphs(r)){
      out.push(circle(x,a.sy(q[a.key]),4,a.color,bg,1.3),
        write(Number(q[a.key].toFixed(2)).toString(),14,a.center+23,a.color,14,'start',600));
    }
    return out.join('');
  }
  function curves(r,q){
    const out=[write('02   一个回转周期',14,28,faint,14),write('θ / °',end,28,faint,14,'end')];
    const {p}=r;
    let offset=0;
    for(const [i,w] of [p.rise,p.high,p.fall,360-p.rise-p.high-p.fall].entries()){
      if(!w)continue;
      const a=sx(offset),b=sx(offset+w);
      out.push(`<rect x="${a}" y="42" width="${b-a}" height="417" fill="${i%2?'#203b45':'#19323e'}"/>`);
      if(b-a>40)out.push(write(C.phases[i],(a+b)/2,58,faint,12,'middle'));
      offset+=w;
    }
    for(let a=0;a<=360;a+=60)out.push(line(sx(a),62,sx(a),458,grid,.9),write(a,sx(a),482,faint,12,'middle'));
    for(const row of graphs(r)){
      const {key,label,unit,color,center,sy}=row;
      out.push(write(label,14,center-5,ink,18,'start',600),write(unit,36,center-5,faint,12),
        line(start,sy(0),end,sy(0),grey,.8));
      if(key==='pressure')for(const limit of [p.limit,-p.limit])
        out.push(line(start,sy(limit),end,sy(limit),pink,1,'3 5'));
      const pts=r.samples.map(v=>fixed(sx(v.angle))+','+fixed(sy(v[key])));
      pts.push(end+','+fixed(sy(r.samples[0][key])));
      out.push(`<polyline fill="none" points="${pts.join(' ')}" stroke="${color}" stroke-width="2.3" stroke-linejoin="round"/>`);
    }
    out.push(`<g id="cross">${cursor(r,q)}</g>`);
    return out.join('');
  }
  const device=(r,q)=>wrap(444,body(r,q),'滚子从动件与工作轮廓');
  const chart=(r,q)=>wrap(534,curves(r,q),'位移、速度、加速度和压力角');
  function sheet(r,angle=42){
    const q=C.pose(r.p,angle);
    const title=`${C.names[r.p.law]}   ·   Rb ${r.p.base} mm   ·   r ${r.p.roller} mm   ·   h ${r.p.lift} mm   ·   ${r.p.rpm} rpm`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 545" font-family="Consolas, Arial, Microsoft YaHei, sans-serif" role="img" aria-label="凸轮与运动规律">
    <rect width="980" height="545" fill="${bg}"/>${body(r,q)}<g transform="translate(446 0)">${curves(r,q)}</g>
    ${line(444,20,444,488,grid)}${line(20,502,960,502,grid)}${write('CamProfile',20,530,gold,17,'start',600)}
    ${write(title,959,530,ink,15,'end')}</svg>`;
  }
  function step(doc,r,q){
    doc.getElementById('disc').setAttribute('transform','rotate('+(-q.angle)+')');
    doc.getElementById('moving').innerHTML=roller(r,q);
    doc.getElementById('cross').innerHTML=cursor(r,q);
  }
  const api={device,chart,sheet,step,start,end};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.CamArt=api;
})(globalThis);
