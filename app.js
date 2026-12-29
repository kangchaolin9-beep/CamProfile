(() => {
  'use strict';
  const C=Cam,A=CamArt,$=id=>document.getElementById(id);
  const cases=[...document.querySelectorAll('[data-case]')];
  const peak=(r,key)=>Math.abs(r.best[key][key]);
  const f=(v,n=2)=>v.toFixed(n);
  let result,angle=42,raf=0,valid=false;
  function stop(){
    cancelAnimationFrame(raf);raf=0;$('play').textContent='▶ 慢放';
  }
  function show(deg){
    if(!valid)return;
    angle=(deg+360)%360;
    const q=C.pose(result.p,angle);
    A.step(document,result,q);
    $('angle').value=angle;
    $('readout').textContent=f(angle,2)+'°';
  }
  function play(){
    if(raf){stop();return}
    let last=performance.now();
    function step(now){
      show(angle+Math.max(0,now-last)*360/8000);
      last=now;raf=requestAnimationFrame(step);
    }
    $('play').textContent='Ⅱ 暂停';
    raf=requestAnimationFrame(step);
  }
  function metrics(r){
    const {p,best}=r;
    $('stats').innerHTML=[
      ['最大 |α| / °',peak(r,'pressure'),!r.within],
      ['峰值 |v| / mm/s',peak(r,'speed')],
      ['峰值 |a| / m/s²',peak(r,'acc')],
      ['凸曲率半径余量 / mm',r.margin,r.risk]
    ].map(([label,n,warn])=>`<div><span>${label}</span><b class="${warn?'warn':''}">${f(n)}</b></div>`).join('');
    $('status').classList.toggle('warn',!r.exportable||!r.within);
    $('status').textContent=(!r.exportable?'几何风险 · DXF 已停用':'离散检查未见干涉')+
      (r.within?' · 压力角在参考范围内':' · 压力角超出参考线');
    const notes=[`理论轮廓最小凸曲率半径 ${f(r.rho)} mm，位于 ${f(best.kappa.angle)}°。滚子半径 ${p.roller} mm。`];
    if(r.risk)notes.push('局部法向偏置出现尖点或反折风险，红点标出风险区间。');
    if(r.interference)notes.push(`${r.interference.center}° 的滚子圆覆盖了 ${r.interference.profile}° 的轮廓采样点。图中白点仅显示理论位置。`);
    if(!r.within)notes.push(`最大压力角超过参考值 ${p.limit}°，可尝试增大基圆或延长分度角。`);
    if(r.within&&r.exportable)notes.push('拖动角度滑块或点击右侧曲线读取同一时刻的结果。');
    $('note').textContent=notes.join(' ');
    $('note').classList.toggle('warn',!r.exportable||!r.within);
    const durations=[p.rise,p.high,p.fall,360-p.rise-p.high-p.fall];
    $('low').textContent=durations[3];
    $('timing').innerHTML=durations.map((w,i)=>w?`<div title="${C.phases[i]} ${w}°" style="flex:${w};background:${['#ffbf69','#95aeb1','#72d8d5','#527681'][i]}"></div>`:'').join('');
  }
  function comparison(results){
    const cells=results.map(r=>{
      const active=r.p.law===result.p.law;
      return `<tr class="${active?'active':''}"><td><button class="link" data-law="${r.p.law}" aria-pressed="${active}">${C.names[r.p.law]}</button></td>
      <td class="${r.within?'':'warn'}">${f(peak(r,'pressure'))}</td>
      <td>${f(peak(r,'speed'))}</td><td>${f(peak(r,'acc'))}</td>
      <td>${f(r.rho)}</td><td class="${r.exportable?'':'warn'}">${r.exportable?'未检出':'存在风险'}</td></tr>`;
    });
    $('compare').innerHTML=`<table aria-label="运动规律对照"><thead><tr><th>规律</th><th>最大 |α| / °</th><th>峰值 |v| / mm/s</th><th>峰值 |a| / m/s²</th><th>最小凸曲率半径 / mm</th><th>离散干涉与根切</th></tr></thead><tbody>${cells.join('')}</tbody></table>`;
  }
  function compute(){
    stop();valid=false;
    const p={};
    for(const k of Object.keys(C.defaults))p[k]=k==='law'?$(k).value:$(k).valueAsNumber;
    for(const b of cases)b.setAttribute('aria-pressed',Object.keys(p).every(k=>p[k]===C.presets[b.dataset.case][k]));
    try{
      if(!$('form').checkValidity())throw new RangeError('请检查标红参数，分度角使用整数度');
      const all=C.compare(p);
      result=all.find(r=>r.p.law===p.law);
      const q=C.pose(p,angle);
      $('device').innerHTML=A.device(result,q);
      $('curves').innerHTML=A.chart(result,q);
      metrics(result);comparison(all);
      valid=true;show(angle);
    }catch(e){
      $('status').textContent=e.message;
      $('status').classList.add('warn');
      $('note').textContent='图形保留上次有效工况，修改参数后恢复运行与导出。';
      $('note').classList.add('warn');
      $('timing').replaceChildren();$('low').textContent='—';
      $('compare').replaceChildren();
    }
    document.querySelector('.board').classList.toggle('stale',!valid);
    for(const id of ['saveSvg','saveCsv','play','angle','peak','critical'])$(id).disabled=!valid;
    $('saveDxf').disabled=!valid||!result.exportable;
  }
  function preset(name){
    const p=C.presets[name];
    for(const [k,v] of Object.entries(p))$(k).value=v;
    angle=name==='sharp'?32:42;compute();
  }
  function download(suffix,type,txt){
    const a=document.createElement('a');
    a.download=`CamProfile-${result.p.law}-Rb${result.p.base}.${suffix}`;
    a.href=URL.createObjectURL(new Blob([txt],{type}));a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1100);
  }
  $('form').onsubmit=e=>e.preventDefault();
  $('form').oninput=compute;
  for(const b of cases)b.onclick=()=>preset(b.dataset.case);
  $('reset').onclick=()=>preset('feeder');
  $('play').onclick=play;
  $('angle').oninput=()=>{stop();show($('angle').valueAsNumber)};
  $('peak').onclick=()=>{stop();show(result.best.pressure.angle)};
  $('critical').onclick=()=>{stop();show(result.best.kappa.angle)};
  $('compare').onclick=e=>{if(e.target.dataset.law){$('law').value=e.target.dataset.law;compute()}};
  function scrub(e){
    if(!valid)return;
    const rect=$('curves').querySelector('svg').getBoundingClientRect();
    const u=((e.clientX-rect.left)*534/rect.width-A.start)/(A.end-A.start);
    stop();show(Math.max(0,Math.min(359.75,Math.round(u*1440)/4)));
  }
  $('curves').onpointerdown=e=>{if(e.isPrimary&&e.button===0){$('curves').setPointerCapture(e.pointerId);scrub(e)}};
  $('curves').onpointermove=e=>{if($('curves').hasPointerCapture(e.pointerId))scrub(e)};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  $('saveSvg').onclick=()=>download('svg','image/svg+xml',A.sheet(result,angle));
  $('saveCsv').onclick=()=>download('csv','text/csv;charset=utf-8','\ufeff'+C.csv(result));
  $('saveDxf').onclick=()=>download('dxf','application/dxf',C.dxf(result));
  preset('feeder');
})();
