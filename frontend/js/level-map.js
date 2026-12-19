// Centros de las fichas pintadas en campus_map.webp, en coordenadas de la ilustración.
const UniversityMapPoints=[
  [271,516],[313,491],[349,457],[348,411],[303,376],[243,352],[179,326],[152,283],
  [177,240],[232,211],[300,196],[409,205],[460,224],[510,248],[555,280],[577,321],
  [563,364],[525,399],[481,430],[445,466],[427,508],[434,553],[477,593],[561,618],
  [654,618],[734,594],[785,572],[845,563],[908,570],[971,591],[1036,596],[1095,576],
  [1125,539],[1121,494],[1080,458],[1019,438],[955,425],[903,396],[897,354],[937,317],
  [970,281],[963,236],[913,204],[845,195],[780,207],[728,242],[666,257]
];
const LevelMap={
  key:'puma-blast-university-progress-v1',selected:1,page:null,travelToken:0,
  read(){
    try{const saved=JSON.parse(localStorage.getItem(this.key)||'{}');return {unlocked:Math.max(1,Math.floor(Number(saved.unlocked)||1)),stars:saved.stars||{}}}
    catch{return {unlocked:1,stars:{}}}
  },
  complete(level){
    const saved=this.read();saved.unlocked=Math.max(saved.unlocked,level+1);
    saved.stars[level]=Math.max(saved.stars[level]||0,3);
    try{localStorage.setItem(this.key,JSON.stringify(saved))}catch{}
  },
  pageFor(level){
    const size=UniversityMapPoints.length,start=Math.floor((level-1)/size)*size+1;
    return {start,end:start+size-1,stage:universityStage(level)};
  },
  showCurrent(){this.selected=this.read().unlocked;this.render(this.selected)},
  render(level=this.selected){
    this.selected=level;this.page=this.pageFor(level);
    const {start,end,stage}=this.page,saved=this.read();
    const width=1210,height=681,points=UniversityMapPoints;
    const svg=document.querySelector('#map-path'),nodes=document.querySelector('#map-nodes');
    svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('preserveAspectRatio','none');
    svg.replaceChildren();nodes.replaceChildren();
    const ns='http://www.w3.org/2000/svg';
    for(let i=1;i<points.length;i++){
      const [x,y]=points[i-1],[a,b]=points[i],horizontal=Math.abs(a-x)>Math.abs(b-y);
      const cx=(x+a)/2+(horizontal?0:width*.035),cy=(y+b)/2+(horizontal?-height*.035:0);
      const d=`M ${x} ${y} Q ${cx} ${cy} ${a} ${b}`;
      for(const cls of ['path-line']){
        const path=document.createElementNS(ns,'path');path.setAttribute('d',d);path.setAttribute('class',cls);
        if(cls==='path-line')path.dataset.segment=i-1;
        svg.append(path);
      }
    }
    points.forEach(([x,y],i)=>{
      const n=start+i,button=document.createElement('button');
      button.className='map-node '+(n>saved.unlocked?'locked':n<saved.unlocked?'completed':'current')+(n===level?' selected':'');
      button.style.left=`${x/width*100}%`;button.style.top=`${y/height*100}%`;
      button.textContent=n>saved.unlocked?'🔒':String(n);
      button.disabled=n>saved.unlocked;button.setAttribute('aria-label',`Nivel ${n}${n>saved.unlocked?', bloqueado':''}`);
      button.addEventListener('click',()=>this.select(n));nodes.append(button);
    });
    this.points=points;
    const puma=document.querySelector('#map-puma'),position=saved.unlocked>=start&&saved.unlocked<=end?saved.unlocked:level<=saved.unlocked?level:null;
    puma.hidden=position===null;if(position!==null)this.positionPuma(position-start);
    this.centerPoint(points[level-start]);
    document.querySelector('#map-prev').disabled=start===1;
    this.updateDetails(level,stage);
  },
  select(level){
    if(level>this.read().unlocked||level<this.page.start||level>this.page.end)return;
    this.selected=level;
    document.querySelectorAll('.map-node').forEach((node,i)=>node.classList.toggle('selected',this.page.start+i===level));
    this.updateDetails(level,universityStage(level));
  },
  updateDetails(level,stage){
    const {start,end}=this.page,saved=this.read();
    document.querySelector('#map-stage').textContent=`${stage.name} · Mapa ${start}–${end}`;
    document.querySelector('#map-level').textContent=`NIVEL ${level}`;
    document.querySelector('#map-goal').textContent=stage.goal;
    const config=universityConfig(level);
    document.querySelector('#map-info').textContent=`Dificultad ${config.difficulty} de 5 · ${config.moves} movimientos · Meta ${config.count}`;
    document.querySelector('#map-play').disabled=level>saved.unlocked;
  },
  positionPuma(index){
    const point=this.points?.[index];if(!point)return;
    this.placePuma(point[0]/1210*100,point[1]/681*100);
    this.centerPoint(point);
  },
  centerPoint(point){
    const viewport=document.querySelector('#map-viewport'),landscape=document.querySelector('#map-landscape');
    if(!viewport||viewport.scrollWidth<=viewport.clientWidth)return;
    viewport.scrollLeft=Math.max(0,point[0]/1210*landscape.offsetWidth-viewport.clientWidth/2);
  },
  placePuma(x,y){const puma=document.querySelector('#map-puma');puma.style.left=x+'%';puma.style.top=y+'%'},
  init(){
    document.querySelector('#map-prev').addEventListener('click',()=>{if(this.page?.start>1)this.render(this.page.start-1)});
    document.querySelector('#map-next').addEventListener('click',()=>{if(this.page)this.render(this.page.end+1)});
    document.querySelector('#map-play').addEventListener('click',()=>{this.travelToken++;GameUI.chooseLevel(this.selected)});
    let last=matchMedia('(max-width: 650px)').matches;
    window.addEventListener('resize',()=>{const now=matchMedia('(max-width: 650px)').matches;if(now!==last){last=now;if(document.body.dataset.screen==='levels')this.render(this.selected)}});
  },
  travel(from,to){
    const token=++this.travelToken;
    window.app.navigate('levels');this.render(to);
    const page=this.page,w=1210,h=681;
    const segment=from>=page.start?document.querySelector(`.map-path [data-segment="${from-page.start}"]`):null;
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?150:1600;
    if(segment){
      const length=segment.getTotalLength(),start=performance.now();
      const frame=now=>{
        if(token!==this.travelToken||document.body.dataset.screen!=='levels')return;
        const t=Math.min(1,(now-start)/duration),ease=t*t*(3-2*t),p=segment.getPointAtLength(length*ease);
        this.placePuma(p.x/w*100,p.y/h*100);
        this.centerPoint([p.x,p.y]);
        if(t<1)requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }else{
      const puma=document.querySelector('#map-puma');puma.hidden=false;
      const point=this.points[to-page.start],x=point[0]/w*100,y=point[1]/h*100;
      this.placePuma(x,y);
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
        puma.animate([{left:'-8%',top:y+'%',opacity:0},{left:x+'%',top:y+'%',opacity:1}],{duration,easing:'ease-out'});
      }
    }
    setTimeout(()=>{if(token===this.travelToken&&document.body.dataset.screen==='levels')GameUI.chooseLevel(to)},duration+800);
  },
  cancel(){this.travelToken++}
};
window.LevelMap=LevelMap;
