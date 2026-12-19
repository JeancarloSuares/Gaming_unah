// Motor local del tablero. Las partidas de cada dispositivo son independientes.
class MatchGame {
  constructor(){this.level=1;this.newGame(1)}
  copy(){return this.grid.map(row=>row.slice())}
  special(value){return value===null?0:Math.floor(value/10)}
  color(value){return value===null||this.special(value)===4?null:value%10}
  shuffleValues(values){
    for(let i=values.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[values[i],values[j]]=[values[j],values[i]]}
    return values;
  }
  randomColor(){return this.palette[Math.floor(Math.random()*this.palette.length)]}
  newGame(level){
    this.level=Math.max(1,Math.min(5,Number(level)||this.level||1));
    this.score=0;this.moves=[25,24,23,22,21][this.level-1];this.target=[600,1000,1500,2100,2800][this.level-1];this.result='playing';
    this.palette=this.shuffleValues(Array.from({length:10},(_,i)=>i)).slice(0,6);
    this.preferred=[];this.pending=[];
    this.grid=Array.from({length:7},()=>Array.from({length:7},()=>this.randomColor()));
    while(this.lines().length){for(const [,cells] of this.lines())for(const [r,c] of cells)this.grid[r][c]=this.randomColor()}
    if(!this.hasMove())this.reshuffle(true);
    return this.state();
  }
  lines(){
    const lines=[];
    for(const direction of [1,2])for(let fixed=0;fixed<7;fixed++){
      const cell=i=>direction===1?[fixed,i]:[i,fixed];
      let start=0;
      while(start<7){
        const [r,c]=cell(start),color=this.color(this.grid[r][c]);let end=start+1;
        while(end<7){const [y,x]=cell(end);if(this.color(this.grid[y][x])!==color)break;end++}
        if(color!==null&&end-start>=3)lines.push([direction,Array.from({length:end-start},(_,i)=>cell(start+i))]);
        start=end;
      }
    }
    return lines;
  }
  matchAt(r,c){
    const color=this.color(this.grid[r][c]);if(color===null)return false;
    for(const [dr,dc] of [[1,0],[0,1]]){
      let count=1;
      for(const sign of [-1,1]){
        let y=r+sign*dr,x=c+sign*dc;
        while(y>=0&&y<7&&x>=0&&x<7&&this.color(this.grid[y][x])===color){count++;y+=sign*dr;x+=sign*dc}
      }
      if(count>=3)return true;
    }
    return false;
  }
  exchange(a,b){
    const [r,c]=a,[y,x]=b;[this.grid[r][c],this.grid[y][x]]=[this.grid[y][x],this.grid[r][c]];
  }
  hint(){
    for(let r=0;r<7;r++)for(let c=0;c<7;c++)for(const [dr,dc] of [[0,1],[1,0]]){
      const y=r+dr,x=c+dc;if(y>=7||x>=7)continue;
      const a=[r,c],b=[y,x],av=this.grid[r][c],bv=this.grid[y][x];
      if(this.special(av)||this.special(bv))return [a,b];
      if(this.color(av)===this.color(bv))continue;
      this.exchange(a,b);const valid=this.matchAt(r,c)||this.matchAt(y,x);this.exchange(a,b);
      if(valid)return [a,b];
    }
    return null;
  }
  hasMove(){return this.hint()!==null}
  reshuffle(force=false){
    if(!force&&this.hasMove())return false;
    const values=this.grid.flat();
    for(let attempt=0;attempt<200;attempt++){
      this.shuffleValues(values);this.grid=Array.from({length:7},(_,r)=>values.slice(r*7,r*7+7));
      if(!this.lines().length&&this.hasMove())return true;
    }
    this.grid=Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>this.palette[(r+c)%this.palette.length]));
    this.grid[0].splice(0,3,this.palette[0],this.palette[1],this.palette[0]);this.grid[1][1]=this.palette[0];
    return true;
  }
  wave(){
    const key=(r,c)=>r*7+c,decode=k=>[Math.floor(k/7),k%7];
    const components=[];
    for(const [direction,line] of this.lines()){
      const cells=new Set(line.map(([r,c])=>key(r,c))),parts=[[direction,line]];
      for(let i=components.length-1;i>=0;i--){
        const part=components[i];
        if([...part.cells].some(k=>cells.has(k))){
          for(const k of part.cells)cells.add(k);
          parts.push(...part.parts);components.splice(i,1);
        }
      }
      components.push({cells,parts});
    }
    const hit=new Set(),protectedCells=new Set(),created=[],groups=[];
    for(const {cells,parts} of components){
      groups.push(cells.size);for(const k of cells)hit.add(k);
      const longest=Math.max(...parts.map(([,line])=>line.length));
      let special=0;
      if(longest>=5)special=4;
      else if(new Set(parts.map(([d])=>d)).size>1)special=3;
      else if(longest===4)special=parts[0][0]===1?2:1;
      if(!special)continue;
      const intersection=[...cells].filter(k=>parts.filter(([,line])=>line.some(([r,c])=>key(r,c)===k)).length>1);
      const candidates=[...(special===3?intersection:[]),...this.preferred.map(([r,c])=>key(r,c)),...intersection,
        ...parts.map(([,line])=>key(...line[Math.floor(line.length/2)])),...cells];
      const location=candidates.find(k=>cells.has(k)&&!this.special(this.grid[Math.floor(k/7)][k%7]));
      if(location!==undefined){
        const [r,c]=decode(location),value=special*10+this.color(this.grid[r][c]);
        created.push([r,c,value]);protectedCells.add(location);
      }
    }
    const targets=new Map(this.pending.map(([cell,target])=>[key(...cell),target]));
    for(const k of targets.keys())hit.add(k);
    const effects=[],activated=new Set();
    if(targets.size===2){
      const positions=[...targets.keys()],kinds=positions.map(k=>this.special(this.grid[Math.floor(k/7)][k%7]));
      if(kinds.includes(3)&&kinds.some(k=>k===1||k===2)){
        const [r,c]=this.preferred[0],cr=Math.max(1,Math.min(5,r)),cc=Math.max(1,Math.min(5,c));
        positions.forEach(k=>activated.add(k));
        for(let y=0;y<7;y++)for(let x=0;x<7;x++)if(Math.abs(y-cr)<=1||Math.abs(x-cc)<=1)hit.add(key(y,x));
        effects.push([cr,cc,'cross']);
      }
    }
    while(true){
      const active=[...hit].sort((a,b)=>a-b).find(k=>!protectedCells.has(k)&&!activated.has(k)&&this.special(this.grid[Math.floor(k/7)][k%7]));
      if(active===undefined)break;
      activated.add(active);const [r,c]=decode(active),special=this.special(this.grid[r][c]);
      effects.push([r,c,['','horizontal','vertical','area','color'][special]]);
      const target=targets.get(active)??this.randomColor();
      for(let y=0;y<7;y++)for(let x=0;x<7;x++){
        if((special===1&&y===r)||(special===2&&x===c)||(special===3&&Math.abs(y-r)<=1&&Math.abs(x-c)<=1)||
          (special===4&&(target===-1||this.color(this.grid[y][x])===target)))hit.add(key(y,x));
      }
    }
    const matched=new Set(components.flatMap(part=>[...part.cells]));
    const removed=[...hit].filter(k=>!protectedCells.has(k));
    const extra=removed.filter(k=>!matched.has(k)).length;if(extra)groups.push(extra);
    for(const k of removed){const [r,c]=decode(k);this.grid[r][c]=null}
    for(const [r,c,value] of created)this.grid[r][c]=value;
    this.pending=[];this.preferred=[];
    return {removed:removed.map(decode),groups,created,effects};
  }
  collapse(){
    const falls=[];
    for(let c=0;c<7;c++){
      const survivors=[];
      for(let r=0;r<7;r++)if(this.grid[r][c]!==null)survivors.push([r,this.grid[r][c]]);
      const slots=7-survivors.length;
      for(let i=0;i<survivors.length;i++){
        const [source,value]=survivors[survivors.length-1-i],target=6-i;this.grid[target][c]=value;
        if(source!==target)falls.push([value,c,source,target]);
      }
      for(let r=0;r<slots;r++){const value=this.randomColor();this.grid[r][c]=value;falls.push([value,c,r-slots,r])}
    }
    return falls;
  }
  state(){
    return {board:this.copy(),score:this.score,moves:this.moves,target:this.target,level:this.level,result:this.result,has_move:this.hasMove(),audio:{music_volume:.35,effects_volume:.9}};
  }
  swap(a,b){
    if(this.result!=='playing'||!Array.isArray(a)||!Array.isArray(b)||Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])!==1)
      return {valid:false,...this.state()};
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
    while(true){
      const before=this.copy(),wave=this.wave();if(!wave.removed.length)break;
      const combo=cascades.length+1,points=wave.groups.reduce((sum,n)=>sum+(n===3?30:n===4?60:100)*combo,0);
      this.score+=points;const falls=this.collapse();
      cascades.push({...wave,combo,points,before,falls,after:this.copy()});
    }
    const reshuffled=!this.hasMove()?this.reshuffle():false;
    if(this.score>=this.target)this.result='won';else if(this.moves<=0)this.result='lost';
    return {valid:true,swap_board,cascades,reshuffled,...this.state()};
  }
}
window.MatchGame=MatchGame;
