// Retos y progresión del Camino Universitario.
const UniversityStages=[
  {start:1,end:10,name:'Primer Ingreso',kind:'ice',goal:'Libera a los pumitas del hielo',image:'ice_2'},
  {start:11,end:25,name:'Hora de Almuerzo',kind:'food',goal:'Despeja los pastelitos',image:'food_3'},
  {start:26,end:40,name:'Semana de Parciales',kind:'exam',goal:'Califica los exámenes',image:''},
  {start:41,end:55,name:'Paseo por el Campus',kind:'dog',goal:'Despierta a los perros',image:'dog_sleep'},
  {start:56,end:70,name:'Trámites en el D1',kind:'belt',goal:'Destruye las fichas indicadas',image:''},
  {start:71,end:Infinity,name:'Recta Final',kind:'diploma',goal:'Entrega los títulos en Registro',image:''}
];
function universityStage(level){return UniversityStages.find(s=>level>=s.start&&level<=s.end)||UniversityStages[0]}
function universityConfig(level){
  level=Math.max(1,Math.floor(Number(level)||1));
  const stage=universityStage(level),local=level-stage.start;
  const random=seededUniversityRandom(level);
  const difficulty=Math.max(1,Math.min(5,1+Math.floor(local/3)+(local>2?Math.floor(random()*3)-1:0)));
  const count=stage.kind==='belt'?45+difficulty*12:stage.kind==='diploma'?Math.min(3,1+Math.floor(difficulty/2)):Math.min(12,2+difficulty*2+Math.floor(random()*2));
  return {level,stage:stage.name,kind:stage.kind,difficulty,count,moves:22+difficulty*2,
    beltRow:1+Math.floor(random()*5),direction:random()<.5?-1:1};
}
function seededUniversityRandom(seed){
  let state=(Math.imul(seed,2654435761)^0x9e3779b9)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
}
class UniversityGame extends MatchGame{
  special(value){return value===null||value>=50?0:Math.floor(value/10)}
  color(value){return value===null||value>=50||this.special(value)===4?null:value%10}
  shuffleValues(values){
    for(let i=values.length-1;i>0;i--){const j=Math.floor((this.random||Math.random)()*(i+1));[values[i],values[j]]=[values[j],values[i]]}
    return values;
  }
  randomColor(){return this.palette[Math.floor(this.random()*this.palette.length)]}
  newGame(level=1){
    this.config=universityConfig(level);this.level=this.config.level;
    this.random=seededUniversityRandom(this.level);
    this.score=0;this.moves=this.config.moves;this.target=this.config.count;this.progress=0;this.result='playing';
    this.palette=this.shuffleValues(Array.from({length:10},(_,i)=>i)).slice(0,Math.max(5,7-Math.floor(this.config.difficulty/2)));
    this.preferred=[];this.pending=[];this.obstacles=[];
    this.grid=Array.from({length:7},()=>Array.from({length:7},()=>this.randomColor()));
    const kind=this.config.kind;
    if(['ice','food','exam','dog'].includes(kind)){
      const positions=this.shuffleValues(Array.from({length:49},(_,k)=>k));
      const prior={ice:[],food:['ice'],exam:['ice','food'],dog:['ice','food','exam']}[kind];
      for(const k of positions){
        if(this.obstacles.length>=this.config.count)break;
        const r=Math.floor(k/7),c=k%7;
        // Conserva espacio para intercambios y para golpear cada bloque.
        if(r===0&&c===0)continue;
        const blockKind=prior.length&&this.random()<.22?prior[Math.floor(this.random()*prior.length)]:kind;
        const hp=blockKind==='ice'||blockKind==='food'||blockKind==='exam'?3:1;
        this.obstacles.push({r,c,kind:blockKind,hp,max:hp});
        if(blockKind!=='exam')this.grid[r][c]=null;
      }
    }
    if(kind==='belt'){
      const cols=this.shuffleValues([0,1,2,3,4,5,6]);
      const amount=1+Math.floor(this.random()*3),types=['ice','food','exam','dog'];
      for(let i=0;i<amount;i++){
        const blockKind=types[Math.floor(this.random()*types.length)],hp=blockKind==='dog'?1:3;
        const r=this.config.beltRow,c=cols[i];
        this.obstacles.push({r,c,kind:blockKind,hp,max:hp});
        if(blockKind!=='exam')this.grid[r][c]=null;
      }
    }
    this.fillWithoutMatches();
    if(kind==='diploma'){
      const cols=this.shuffleValues([0,1,2,3,4,5,6]);
      for(let i=0;i<this.config.count;i++)this.grid[0][cols[i]]=50;
    }
    if(!this.hasMove())this.reshuffle(true);
    return this.state();
  }
  fillWithoutMatches(){
    for(let r=0;r<7;r++)for(let c=0;c<7;c++){
      if(this.grid[r][c]===null||this.grid[r][c]>=50)continue;
      const options=this.palette.filter(color=>!(c>=2&&this.color(this.grid[r][c-1])===color&&this.color(this.grid[r][c-2])===color)&&
        !(r>=2&&this.color(this.grid[r-1][c])===color&&this.color(this.grid[r-2][c])===color));
      this.grid[r][c]=options[Math.floor(this.random()*options.length)];
    }
  }
  movable(r,c){const value=this.grid[r]?.[c];return value!==null&&value!==undefined&&value<50}
  hint(){
    for(let r=0;r<7;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[0,1],[1,0]]){
      const y=r+dr,x=c+dc;if(y>=7||x>=7||!this.movable(r,c)||!this.movable(y,x))continue;
      const a=[r,c],b=[y,x],av=this.grid[r][c],bv=this.grid[y][x];
      if(this.special(av)||this.special(bv))return [a,b];
      if(this.color(av)===this.color(bv))continue;
      this.exchange(a,b);const valid=this.matchAt(r,c)||this.matchAt(y,x);this.exchange(a,b);
      if(valid)return [a,b];
    }
    return null;
  }
  reshuffle(force=false){
    if(!force&&this.hasMove())return false;
    const spots=[],values=[];
    for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(this.movable(r,c)){spots.push([r,c]);values.push(this.grid[r][c])}
    for(let n=0;n<250;n++){
      this.shuffleValues(values);spots.forEach(([r,c],i)=>this.grid[r][c]=values[i]);
      if(!this.lines().length&&this.hasMove())return true;
    }
    for(let n=0;n<80;n++){
      this.fillWithoutMatches();if(this.hasMove())return true;
    }
    return false;
  }
  wave(){
    const before=this.copy(),wave=super.wave();
    const struck=[...wave.removed,...wave.created.map(([r,c])=>[r,c])];
    const specialHit=wave.effects.length>0,damage=[];
    for(const block of this.obstacles){
      if(block.hp<=0)continue;
      const direct=struck.some(([r,c])=>r===block.r&&c===block.c);
      const adjacent=struck.some(([r,c])=>Math.abs(r-block.r)+Math.abs(c-block.c)===1);
      if(block.kind==='exam'?direct:adjacent||(specialHit&&direct)){
        const from=block.hp;block.hp--;
        damage.push({...block,from});
        if(!block.hp&&this.config.kind!=='belt')this.progress++;
      }
    }
    this.obstacles=this.obstacles.filter(b=>b.hp>0);
    // Los títulos sobreviven a cualquier poder y los bloqueos conservan su casilla.
    for(let r=0;r<7;r++)for(let c=0;c<7;c++)if(before[r][c]===50)this.grid[r][c]=50;
    for(const b of this.obstacles)if(b.kind!=='exam')this.grid[b.r][b.c]=null;
    for(const b of damage)if(!b.hp&&b.kind!=='exam')this.grid[b.r][b.c]=null;
    wave.removed=wave.removed.filter(([r,c])=>before[r][c]!==null&&before[r][c]!==50);
    if(this.config.kind==='belt')this.progress+=wave.removed.length;
    return {...wave,damage,obstaclesAfter:this.obstacles.map(b=>({...b})),progress:this.progress};
  }
  collapse(){
    const falls=[],blocked=new Set(this.obstacles.filter(b=>b.kind!=='exam').map(b=>b.r*7+b.c));
    for(let c=0;c<7;c++){
      let bottom=6;
      while(bottom>=0){
        if(blocked.has(bottom*7+c)){bottom--;continue}
        let top=bottom;while(top>0&&!blocked.has((top-1)*7+c))top--;
        const survivors=[];
        for(let r=top;r<=bottom;r++)if(this.grid[r][c]!==null)survivors.push([r,this.grid[r][c]]);
        let target=bottom;
        for(let i=survivors.length-1;i>=0;i--){const [source,value]=survivors[i];this.grid[target][c]=value;
          if(source!==target)falls.push([value,c,source,target]);target--}
        for(let r=top;r<=target;r++){const value=this.randomColor();this.grid[r][c]=value;falls.push([value,c,r-(target-top+1),r])}
        bottom=top-1;
      }
    }
    return falls;
  }
  deliver(){
    if(this.config.kind!=='diploma')return [];
    const delivered=[];
    for(let c=0;c<7;c++)if(this.grid[6][c]===50){delivered.push([6,c]);this.grid[6][c]=null;this.progress++}
    return delivered;
  }
  state(){
    return {...super.state(),challenge:{...this.config,progress:this.progress,obstacles:this.obstacles.map(b=>({...b}))}};
  }
  swap(a,b){
    if(this.result!=='playing'||!Array.isArray(a)||!Array.isArray(b)||Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])!==1||
      !this.movable(...a)||!this.movable(...b))return {valid:false,...this.state()};
    const av=this.grid[a[0]][a[1]],bv=this.grid[b[0]][b[1]];
    this.exchange(a,b);
    if(!this.special(av)&&!this.special(bv)&&!this.matchAt(...a)&&!this.matchAt(...b)){
      this.exchange(a,b);return {valid:false,...this.state()};
    }
    this.preferred=[b,a];this.pending=[];
    for(const [cell,value,partner] of [[b,av,bv],[a,bv,av]])if(this.special(value)){
      let target=this.color(partner);if(this.special(value)===4&&target===null)target=-1;
      this.pending.push([cell,target]);
    }
    this.moves--;const swap_board=this.copy(),cascades=[];
    const resolve=()=>{
      for(let safety=0;safety<100;safety++){
        const before=this.copy(),wave=this.wave();if(!wave.removed.length&&!wave.damage.length)break;
        const combo=cascades.length+1,points=wave.groups.reduce((sum,n)=>sum+(n===3?30:n===4?60:100)*combo,0);
        this.score+=points;const falls=this.collapse(),deliveries=this.deliver();
        if(deliveries.length)falls.push(...this.collapse());
        cascades.push({...wave,combo,points,before,falls,deliveries,progress:this.progress,after:this.copy()});
      }
    };
    resolve();
    if(this.config.kind==='belt'){
      const row=this.config.beltRow,dir=this.config.direction,values=this.grid[row].slice();
      this.grid[row]=values.map((_,c)=>values[(c-dir+7)%7]);
      for(const block of this.obstacles)if(block.r===row)block.c=(block.c+dir+7)%7;
      cascades.push({conveyor:{row,direction:dir},removed:[],created:[],effects:[],falls:[],after:this.copy(),
        obstaclesAfter:this.obstacles.map(b=>({...b})),progress:this.progress});
      resolve();
    }
    if(this.progress>=this.target)this.result='won';else if(this.moves<=0)this.result='lost';
    const reshuffled=this.result==='playing'&&!this.hasMove()?this.reshuffle():false;
    return {valid:true,swap_board,cascades,reshuffled,...this.state()};
  }
}
window.UniversityStages=UniversityStages;window.universityStage=universityStage;window.universityConfig=universityConfig;
window.UniversityGame=UniversityGame;
