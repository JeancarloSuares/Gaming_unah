const CANDY_FILES=['laptop_unah','platillo','cookie','star','books','coffee','baleada','cap','paw','puma'];
const SPECIAL_TYPES=['','horizontal','vertical','area','color'];
const BOOK_VARIANTS=['','rojo','verde','violeta','turquesa'];
const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait=(ms)=>new Promise(resolve=>setTimeout(resolve,reduceMotion()?20:ms));

const GameUI={
  state:null,selected:null,hint:null,idleTimer:null,hintTimer:null,statusTimer:null,paused:false,busy:false,boardBound:false,swipe:null,suppressClickUntil:0,
  artCache:[],
  setImage(image,path){
    const url=window.pumaAsset(path);
    delete image.dataset.retried;image.hidden=false;
    image.parentElement?.querySelector('.art-fallback')?.remove();
    image.onerror=()=>{
      if(!image.dataset.retried){image.dataset.retried='1';image.src=url+'&retry=1';return}
      image.onerror=null;image.hidden=true;
      if(image.parentElement&&!image.parentElement.querySelector('.art-fallback')){
        const fallback=document.createElement('span');fallback.className='art-fallback';
        fallback.textContent='✦';image.parentElement.append(fallback);
      }
    };
    image.src=url;
  },
  preloadArt(){
    if(this.artCache.length||navigator.connection?.saveData)return;
    const urls=[
      ...CANDY_FILES.map(name=>`/assets/images/candies/${name}.png`),
      ...BOOK_VARIANTS.filter(Boolean).map(name=>`/assets/images/candies/books_${name}.webp`),
      '/assets/images/levels/certificate.webp','/assets/images/levels/exam.webp',
      ...['ice_2','ice_3','ice_free','pumita','food_0','food_1','food_2','food_3','dog_sleep','dog_awake','dog_run'].map(name=>`/assets/images/levels/${name}.webp`)
    ];
    let next=0;
    const load=()=>{
      if(next>=urls.length)return;
      const image=new Image();this.artCache.push(image);
      image.onload=image.onerror=()=>load();
      image.src=window.pumaAsset(urls[next++]);
    };
    for(let i=0;i<3;i++)load();
  },
  showConnection(ok,message){
    const el=document.querySelector('#connection-status');
    if(!el)return;
    el.classList.toggle('online',ok);el.classList.toggle('offline',!ok);
    el.lastChild.textContent=ok?' Servidor conectado':' '+message;
  },
  async refresh(){try{this.state=await GameAPI.state();this.showConnection(true);this.updateHud();return true}catch{this.showConnection(false,'sin conexión');return false}},
  updateHud(){
    if(!this.state)return;
    const s=this.state;
    document.querySelector('#level-label').textContent=`NIVEL ${String(s.level).padStart(2,'0')}`;
    document.querySelector('#moves-value').textContent=s.moves;
    document.querySelector('#score-value').textContent=s.score.toLocaleString('es-HN');
    document.querySelector('#target-value').textContent=s.target.toLocaleString('es-HN');
    const challenge=s.challenge;
    const pct=Math.min(100,Math.floor((challenge?.progress||0)/s.target*100));
    document.querySelector('#target-value').textContent=`${challenge?.progress||0} / ${s.target}`;
    document.querySelector('#challenge-title').textContent=challenge?.stage||'';
    const descriptions={ice:'Combina junto al hielo para liberar pumitas.',food:'Combina junto a los pastelitos para quitar sus capas.',exam:'Combina sobre las hojas para calificarlas.',dog:'Combina junto a los perros para despertarlos.',belt:'Destruye fichas mientras la fila avanza cada turno.',diploma:'Haz descender los títulos hasta la última fila.'};
    document.querySelector('#challenge-copy').textContent=descriptions[challenge?.kind]||'';
    document.querySelector('#progress-value').textContent=`${pct}%`;
    document.querySelector('#progress-fill').style.width=`${pct}%`;
    document.querySelector('#stars-row').querySelectorAll('span').forEach((star,i)=>star.classList.toggle('earned',pct>=(i+1)*100/3));
  },
  bookImage(){
    const variant=BOOK_VARIANTS[((this.state?.level||1)-1)%BOOK_VARIANTS.length];
    return '/assets/images/candies/books'+(variant?'_'+variant+'.webp':'.png');
  },
  renderBoard(falls=[]){
    if(!this.state)return;
    const board=document.querySelector('#game-board');
    if(!this.boardBound){
      board.addEventListener('click',event=>{
        if(Date.now()<this.suppressClickUntil)return;
        const tile=event.target.closest('.tile');if(tile)this.pick(Number(tile.dataset.row),Number(tile.dataset.col));
      });
      board.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch'&&event.pointerType!=='pen')return;
        const tile=event.target.closest('.tile');if(!tile||this.busy||this.paused)return;
        this.swipe={id:event.pointerId,x:event.clientX,y:event.clientY,r:Number(tile.dataset.row),c:Number(tile.dataset.col),size:tile.getBoundingClientRect().width};
        board.setPointerCapture(event.pointerId);
      });
      board.addEventListener('pointerup',event=>{
        const start=this.swipe;if(!start||start.id!==event.pointerId)return;
        this.swipe=null;
        const dx=event.clientX-start.x,dy=event.clientY-start.y;
        if(Math.max(Math.abs(dx),Math.abs(dy))<Math.max(16,start.size*.28)){
          this.suppressClickUntil=Date.now()+350;this.pick(start.r,start.c);return;
        }
        const r=start.r+(Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0);
        const c=start.c+(Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):0);
        this.suppressClickUntil=Date.now()+350;
        if(r<0||r>=7||c<0||c>=7)return;
        this.selected=[start.r,start.c];this.pick(r,c);
      });
      board.addEventListener('pointercancel',()=>{this.swipe=null});
      board.addEventListener('keydown',event=>{
        const tile=event.target.closest('.tile');if(tile)this.tileKey(event,Number(tile.dataset.row),Number(tile.dataset.col));
      });
      this.boardBound=true;
    }
    const fragment=document.createDocumentFragment();
    const fallMap=new Map(falls.map((item)=>[`${item[3]}:${item[1]}`,item]));
    const styles=falls.length?getComputedStyle(board):null;
    const tileSize=styles?(parseFloat(styles.getPropertyValue('--cell'))||48):0;
    const gap=styles?(parseFloat(styles.rowGap)||5):0;
    this.state.board.forEach((row,r)=>row.forEach((kind,c)=>{
      const button=document.createElement('button');button.type='button';button.className='tile';
      button.dataset.row=r;button.dataset.col=c;button.setAttribute('role','gridcell');
      if(kind===null){button.classList.add('empty');button.setAttribute('aria-label',`Casilla bloqueada, fila ${r+1}, columna ${c+1}`)}
      else if(kind===50){
        button.classList.add('diploma-tile');button.setAttribute('aria-label','Título de graduación');
        const img=document.createElement('img');img.alt='';this.setImage(img,'/assets/images/levels/certificate.webp');button.append(img);
      }
      else{
        const special=Math.floor(kind/CANDY_FILES.length),color=kind%CANDY_FILES.length;
        const type=SPECIAL_TYPES[special];
        button.setAttribute('aria-label',`${this.name(kind)}, fila ${r+1}, columna ${c+1}`);
        if(type)button.classList.add('special-tile',`special-${type}`);
        const img=document.createElement('img');
        const book=color===4&&type!=='color';
        this.setImage(img,book?this.bookImage():type?`/assets/images/specials/${type==='color'?'color':type+'_'+CANDY_FILES[color]}.png`:`/assets/images/candies/${CANDY_FILES[color]}.png`);
        img.alt='';img.draggable=false;button.append(img);
        if(book&&type){
          const badge=document.createElement('span');badge.className='book-special-badge';
          badge.textContent={horizontal:'↔',vertical:'↕',area:'✦'}[type]||'';button.append(badge);
        }
      }
      const block=this.state.challenge?.obstacles.find(b=>b.r===r&&b.c===c);
      if(block){
        button.classList.add('challenge-tile',`block-${block.kind}`);
        const image=document.createElement('img');image.className='block-art';image.alt='';
        const art=block.kind==='ice'?(block.hp===3?'ice_3':'ice_2'):block.kind==='food'?'food_'+block.hp:block.kind==='dog'?'dog_sleep':'exam';
        if(block.kind==='ice'&&block.hp===1)button.classList.add('ice-fractured');
        this.setImage(image,'/assets/images/levels/'+art+'.webp');button.append(image);
        if(block.kind==='exam'){const grade=document.createElement('span');grade.className='grade-mark';grade.textContent=`${(block.max-block.hp)*33}%`;button.append(grade)}
        button.setAttribute('aria-label',`${block.kind}, ${block.hp} golpes restantes, fila ${r+1}, columna ${c+1}`);
      }
      if(this.state.challenge?.kind==='belt'&&r===this.state.challenge.beltRow){
        button.classList.add('belt-tile',this.state.challenge.direction>0?'belt-right':'belt-left');
      }
      if(this.selected?.[0]===r&&this.selected?.[1]===c)button.classList.add('selected');
      if(this.hint?.some(([hr,hc])=>hr===r&&hc===c))button.classList.add('hint');
      const fall=fallMap.get(`${r}:${c}`);
      if(fall){button.classList.add('falling');button.style.setProperty('--fall-offset',`${(fall[2]-fall[3])*(tileSize+gap)}px`)}
      fragment.append(button);
    }));
    board.replaceChildren(fragment);
  },
  name(kind){
    const names=['laptop UNAH','platillo','galleta','estrella','libros','café','baleada','birrete','huella de puma','puma'];
    const special=Math.floor(kind/names.length),labels=['',' horizontal',' vertical',' explosiva',' multicolor'];
    return (names[kind%names.length]||'ficha')+(labels[special]||'');
  },
  async pick(r,c){
    if(this.paused||this.busy||this.state?.result!=='playing')return;
    if(this.state.board[r]?.[c]===null||this.state.board[r]?.[c]===50)return;
    this.resetIdle();this.dismissSpeech();
    if(!this.selected){this.selected=[r,c];this.renderBoard();return}
    if(this.selected[0]===r&&this.selected[1]===c){this.selected=null;this.renderBoard();return}
    const first=this.selected,second=[r,c];
    if(Math.abs(first[0]-r)+Math.abs(first[1]-c)!==1){this.selected=second;this.renderBoard();return}
    const original=this.state;this.selected=null;this.busy=true;this.renderBoard();GameAudio.swap();
    try{
      const [result]=await Promise.all([GameAPI.swap(first,second),this.animateSwap(first,second)]);
      if(!result.valid){GameAudio.invalid();await this.animateSwapBack(first,second);this.state=result;this.renderBoard();this.status('Ese intercambio no crea una combinación.');document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`)?.classList.add('invalid');return}
      this.state={...original,board:result.swap_board||original.board};this.renderBoard();
      await this.animateCascades(result.cascades||[]);
      if(result.reshuffled)await this.animateReshuffle(result.board);
      this.state=result;this.hint=null;this.updateHud();this.renderBoard();
      const removed=result.cascades?.reduce((sum,wave)=>sum+wave.removed.length,0)||0;
      const points=result.cascades?.reduce((sum,wave)=>sum+wave.points,0)||0;
      this.status(result.reshuffled?'No quedaban jugadas: mezclamos las fichas.':removed?`¡${removed} fichas destruidas! +${points.toLocaleString('es-HN')} puntos`:'¡Buena combinación!');
      if(result.cascades?.length>1){this.status(`¡COMBO x${result.cascades.length}! +${points.toLocaleString('es-HN')} puntos`);GameAudio.voiceCombo(result.cascades.length)}
      else if(removed&&Math.random()<.35)GameAudio.narrate('combo');
      this.handleResult(result.result);
    }catch(error){
      this.state=original;await this.animateSwapBack(first,second).catch(()=>{});this.renderBoard();
      this.status('No se pudo enviar la jugada. Revisa la conexión.');this.showConnection(false,'sin conexión');
    }finally{this.busy=false;this.resetIdle()}
  },
  async animateSwap(a,b){
    const first=document.querySelector(`.tile[data-row="${a[0]}"][data-col="${a[1]}"]`),second=document.querySelector(`.tile[data-row="${b[0]}"][data-col="${b[1]}"]`);
    if(!first||!second||reduceMotion())return;
    const dx=(b[1]-a[1])*(first.getBoundingClientRect().width+5),dy=(b[0]-a[0])*(first.getBoundingClientRect().height+5);
    await Promise.all([
      first.animate([{transform:'translate(0,0)'},{transform:`translate(${dx}px,${dy}px)`}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}).finished,
      second.animate([{transform:'translate(0,0)'},{transform:`translate(${-dx}px,${-dy}px)`}],{duration:180,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}).finished
    ]);
  },
  async animateSwapBack(a,b){
    const first=document.querySelector(`.tile[data-row="${a[0]}"][data-col="${a[1]}"]`),second=document.querySelector(`.tile[data-row="${b[0]}"][data-col="${b[1]}"]`);
    if(!first||!second||reduceMotion())return;
    const dx=(b[1]-a[1])*(first.getBoundingClientRect().width+5),dy=(b[0]-a[0])*(first.getBoundingClientRect().height+5);
    await Promise.all([
      first.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'translate(0,0)'}],{duration:160,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}).finished,
      second.animate([{transform:`translate(${-dx}px,${-dy}px)`},{transform:'translate(0,0)'}],{duration:160,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'}).finished
    ]);
  },
  async animateCascades(waves){
    for(const wave of waves){
      if(wave.conveyor){
        const {row,direction}=wave.conveyor;
        const tiles=[...document.querySelectorAll(`#game-board .tile[data-row="${row}"]`)];
        if(!reduceMotion())await Promise.all(tiles.map(tile=>tile.animate([{transform:'translateX(0)'},{transform:`translateX(${direction*100}%)`,opacity:.6}],{duration:170,easing:'ease-in-out'}).finished));
        this.state={...this.state,board:wave.after,challenge:{...this.state.challenge,obstacles:wave.obstaclesAfter||[],progress:wave.progress}};this.renderBoard();continue;
      }
      GameAudio.clear(wave.combo||1);
      if(wave.damage?.length)this.animateDamage(wave.damage,wave.progress);
      if(wave.created?.length){
        GameAudio.special();
        wave.created.forEach(([r,c])=>document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`)?.classList.add('forging'));
      }
      if(wave.effects?.length){
        wave.effects.forEach(([,,type],index)=>GameAudio.activate(type,index));
        const type=wave.effects[0][2];
        GameAudio.narrate(type==='color'?'color':type==='area'||type==='cross'?'area':'line');
        this.spawnSpecialEffects(wave.effects,wave.removed);
      }
      wave.removed.forEach(([r,c])=>document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`)?.classList.add('clearing'));
      this.spawnMatchParticles(wave.removed);
      await wait(wave.effects?.length?190:140);
      this.state={...this.state,board:wave.after,challenge:{...this.state.challenge,obstacles:wave.obstaclesAfter||this.state.challenge?.obstacles,progress:wave.progress??this.state.challenge?.progress}};this.renderBoard(wave.falls||[]);
      if(wave.falls?.length)await wait(175);
      document.querySelectorAll('.tile.falling').forEach(tile=>tile.classList.remove('falling'));
    }
  },
  animateDamage(damage,progress){
    const releases=[];
    for(const block of damage){
      const tile=document.querySelector(`.tile[data-row="${block.r}"][data-col="${block.c}"]`);
      if(!tile)continue;
      tile.classList.add('block-hit');
      const img=tile.querySelector('.block-art');
      if(img){
        if(block.kind==='ice'){
          this.setImage(img,'/assets/images/levels/'+(block.hp===0?'ice_free':'ice_2')+'.webp');
          if(block.hp===1)tile.classList.add('ice-fractured');
        }else if(block.kind==='food')this.setImage(img,'/assets/images/levels/food_'+block.hp+'.webp');
        else if(block.kind==='dog'){
          this.setImage(img,'/assets/images/levels/dog_awake.webp');
          setTimeout(()=>{if(img.isConnected)this.setImage(img,'/assets/images/levels/dog_run.webp')},250);
          tile.classList.add('dog-wake');
        }
      }
      if(!block.hp&&(block.kind==='ice'||block.kind==='food'))releases.push({tile,kind:block.kind});
    }
    if(releases.length&&!reduceMotion()){
      releases.forEach(({tile,kind},i)=>this.flyRelease(tile,kind,i).catch(()=>{}));
    }
    const counter=document.querySelector('#target-value');
    if(counter&&Number.isFinite(progress)){
      counter.textContent=`${progress} / ${this.state.target}`;
      const pct=Math.min(100,Math.floor(progress/this.state.target*100));
      document.querySelector('#progress-value').textContent=pct+'%';
      document.querySelector('#progress-fill').style.width=pct+'%';
    }
  },
  async flyRelease(tile,kind,index){
    const rect=tile.getBoundingClientRect(),target=document.querySelector('#target-value')?.getBoundingClientRect();
    if(!target||!rect.width)return;
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const tx=target.left+target.width/2,ty=target.top+target.height/2;
    const art=document.createElement('img');art.className='release-fly';
    this.setImage(art,'/assets/images/levels/'+(kind==='ice'?'pumita':'food_0')+'.webp');art.alt='';
    const size=Math.min(150,Math.max(65,rect.width*2.1));
    Object.assign(art.style,{left:x+'px',top:y+'px',width:size+'px',height:size+'px'});
    document.body.append(art);tile.classList.add('released');
    const jump=Math.max(25,y-Math.max(55,innerHeight*.13));
    const transform=(dx,dy,scale,angle=0)=>`translate(-50%,-50%) translate3d(${dx}px,${dy}px,0) scale(${scale}) rotate(${angle}deg)`;
    try{
      await art.animate([
        {transform:transform(0,0,.6),opacity:0},
        {transform:transform(0,jump-y,1.08,-9),opacity:1,offset:.28},
        {transform:transform(0,jump-y+8,1,7),offset:.4},
        {transform:transform(tx-x,ty-y,.3),opacity:1,offset:.88},
        {transform:transform(tx-x,ty-y,.1),opacity:0}
      ],{duration:950,delay:Math.min(index,11)*35,easing:'cubic-bezier(.25,.65,.3,1)',fill:'both'}).finished;
    }catch{}finally{art.remove()}
  },
  spawnSpecialEffects(effects,removed=[]){
    if(reduceMotion())return;
    const board=document.querySelector('#game-board').getBoundingClientRect();
    const limit=window.matchMedia('(pointer:coarse)').matches?8:16;
    for(const [r,c,type,wide] of effects.slice(0,limit)){
      if(type==='cross'){
        this.spawnSpecialEffects([[r,c,'horizontal',true],[r,c,'vertical',true],[r,c,'area']]);
        continue;
      }
      const tile=document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`);
      if(!tile)continue;
      const rect=tile.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
      const flash=document.createElement('div');flash.className=`special-flash flash-${type}`;
      if(type==='horizontal'){
        flash.style.left=`${board.left}px`;flash.style.top=`${y}px`;flash.style.width=`${board.width}px`;
        if(wide){flash.style.height=`${rect.height*2.6}px`;flash.style.marginTop=`${-rect.height*1.3}px`}
      }
      else if(type==='vertical'){
        flash.style.left=`${x}px`;flash.style.top=`${board.top}px`;flash.style.height=`${board.height}px`;
        if(wide){flash.style.width=`${rect.width*2.6}px`;flash.style.marginLeft=`${-rect.width*1.3}px`}
      }
      else{flash.style.left=`${x}px`;flash.style.top=`${y}px`;flash.style.setProperty('--blast-size',`${rect.width*(type==='area'?3:7)}px`)}
      document.body.append(flash);flash.addEventListener('animationend',()=>flash.remove(),{once:true});
      if(type==='color')this.spawnLightning(x,y,removed);
    }
  },
  spawnLightning(x,y,cells){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.classList.add('lightning-effects');svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);
    const compact=window.matchMedia('(pointer:coarse)').matches;
    for(const [r,c] of cells.slice(0,compact?8:24)){
      const tile=document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`);if(!tile)continue;
      const rect=tile.getBoundingClientRect(),ex=rect.left+rect.width/2,ey=rect.top+rect.height/2;
      let path=`M ${x} ${y}`;
      for(let step=1;step<5;step++){
        const p=step/5,offset=(Math.random()-.5)*18;
        path+=` L ${x+(ex-x)*p+offset} ${y+(ey-y)*p-offset}`;
      }
      path+=` L ${ex} ${ey}`;
      const bolt=document.createElementNS(ns,'path');bolt.setAttribute('d',path);svg.append(bolt);
    }
    document.body.append(svg);svg.addEventListener('animationend',()=>svg.remove(),{once:true});
  },
  async animateReshuffle(nextBoard){
    const tiles=[...document.querySelectorAll('#game-board .tile')];
    GameAudio.shuffle();GameAudio.narrate('shuffle');
    if(reduceMotion()){this.state={...this.state,board:nextBoard};this.renderBoard();return}
    tiles.forEach((tile,index)=>{tile.style.setProperty('--shuffle-index',index);tile.classList.add('shuffling-out')});
    await wait(520);
    this.state={...this.state,board:nextBoard};this.renderBoard();
    const newTiles=[...document.querySelectorAll('#game-board .tile')];
    newTiles.forEach((tile,index)=>{tile.style.setProperty('--shuffle-index',index);tile.classList.add('shuffling-in')});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    await wait(620);newTiles.forEach(tile=>{tile.classList.remove('shuffling-in');tile.style.removeProperty('--shuffle-index')});
  },
  async shuffle(){
    if(this.busy||this.paused||this.state?.result!=='playing')return;
    this.busy=true;this.selected=null;this.hint=null;clearTimeout(this.idleTimer);this.renderBoard();
    try{const result=await GameAPI.shuffle();if(result.reshuffled){await this.animateReshuffle(result.board);this.state=result;this.updateHud();this.renderBoard();this.status('¡Tablero renovado! Encuentra nuevas combinaciones.')}else this.status('No se puede mezclar en este momento.');}
    catch{this.status('No se pudo actualizar el tablero. Revisa la conexión.');this.showConnection(false,'sin conexión')}
    finally{this.busy=false;this.resetIdle()}
  },
  spawnMatchParticles(cells){
    if(reduceMotion())return;
    const palette=['#ffc72c','#ffffff','#48b9f1','#f47c9d','#78d79b'];
    const fragment=document.createDocumentFragment();
    const limit=window.matchMedia('(pointer:coarse)').matches?30:64;
    const budget=Math.max(0,limit-document.querySelectorAll('.match-particle').length);
    const perCell=Math.max(1,Math.min(4,Math.floor(budget/Math.max(1,cells.length))));
    let emitted=0;
    for(const [r,c] of cells){
      if(emitted>=budget)break;
      const tile=document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`);if(!tile)continue;
      const rect=tile.getBoundingClientRect();
      for(let i=0;i<perCell;i++){
        if(emitted>=budget)break;emitted++;
        const particle=document.createElement('i');particle.className='match-particle';
        const angle=Math.random()*Math.PI*2,distance=18+Math.random()*32;
        particle.style.setProperty('--x',`${rect.left+rect.width/2}px`);particle.style.setProperty('--y',`${rect.top+rect.height/2}px`);
        particle.style.setProperty('--dx',`${Math.cos(angle)*distance}px`);particle.style.setProperty('--dy',`${Math.sin(angle)*distance}px`);
        particle.style.setProperty('--particle-color',palette[i%palette.length]);fragment.append(particle);
        particle.addEventListener('animationend',()=>particle.remove(),{once:true});
      }
    }
    document.body.append(fragment);
  },
  tileKey(event,r,c){
    let next=null;if(event.key==='ArrowUp')next=[Math.max(0,r-1),c];else if(event.key==='ArrowDown')next=[Math.min(6,r+1),c];else if(event.key==='ArrowLeft')next=[r,Math.max(0,c-1)];else if(event.key==='ArrowRight')next=[r,Math.min(6,c+1)];
    if(next){event.preventDefault();document.querySelector(`.tile[data-row="${next[0]}"][data-col="${next[1]}"]`)?.focus()}
  },
  status(message,duration=2600){
    clearTimeout(this.statusTimer);document.querySelector('#board-status').textContent=message;
    const speech=document.querySelector('#mascot-message');speech.textContent=message;speech.classList.add('visible');speech.setAttribute('aria-hidden','false');
    this.statusTimer=setTimeout(()=>this.dismissSpeech(),duration);
  },
  dismissSpeech(){
    clearTimeout(this.statusTimer);const speech=document.querySelector('#mascot-message');
    if(speech){speech.classList.remove('visible');speech.setAttribute('aria-hidden','true');speech.textContent=''}
    const status=document.querySelector('#board-status');if(status)status.textContent='Combina 3 o más fichas iguales';
  },
  async requestHint(){
    this.resetIdle();try{const response=await GameAPI.hint();this.hint=response.move;
      if(this.hint){this.status('Prueba estas dos fichas: forman una combinación.');this.renderBoard();clearTimeout(this.hintTimer);this.hintTimer=setTimeout(()=>{this.hint=null;this.renderBoard()},3200)}
      else this.status('No hay intercambios posibles.');
    }catch{this.status('No se pudo obtener una pista.');}
  },
  resetIdle(){clearTimeout(this.idleTimer);clearTimeout(this.hintTimer);this.hint=null;if(this.state?.result!=='playing'||this.paused||document.body.dataset.screen!=='game')return;this.idleTimer=setTimeout(()=>this.requestHint(),8000)},
  resultTimer:null,
  resetResult(){
    clearTimeout(this.resultTimer);this.resultTimer=null;
    const overlay=document.querySelector('#game-overlay');
    overlay.hidden=true;overlay.classList.remove('revealed','won','lost');
    overlay.querySelector('.overlay-card').inert=true;
  },
  handleResult(result){
    if(result!=='won'&&result!=='lost')return;clearTimeout(this.idleTimer);
    this.resetResult();GameAudio.stopMusic();GameAudio.stopNarration();
    const won=result==='won';const mascot=document.querySelector('#overlay-mascot');this.setImage(mascot,won?'/assets/images/mascot/puma_victory.webp':'/assets/images/mascot/puma_defeat.webp');mascot.alt=won?'Puma celebrando la victoria':'Puma triste por perder la partida';document.querySelector('#overlay-icon').innerHTML=window.icon(won?'trophy':'info');
    document.querySelector('#overlay-eyebrow').textContent=won?'NIVEL COMPLETADO':'FIN DE PARTIDA';
    document.querySelector('#overlay-title').textContent=won?'¡Lo lograste!':'¡Sigue intentando!';
    document.querySelector('#overlay-copy').textContent=won?'Completaste el reto del campus. ¿Listo para continuar?':'Se acabaron los movimientos. Intenta completar el reto otra vez.';
    if(won)LevelMap.complete(this.state.level);
    document.querySelector('#overlay-primary').textContent=won?'Siguiente nivel':'Reintentar';
    document.querySelector('#overlay-primary').dataset.next=won?'next':'retry';
    const overlay=document.querySelector('#game-overlay');
    overlay.classList.add(won?'won':'lost');
    overlay.querySelector('.result-intro-label').textContent=won?'¡Victoria!':'Fin de partida';
    overlay.hidden=false;GameAudio.resultSound(won);
    this.resultTimer=setTimeout(()=>{
      if(overlay.hidden||this.state?.result!==result)return;
      overlay.classList.add('revealed');overlay.querySelector('.overlay-card').inert=false;
      GameAudio.narrate(won?'win':'loss',true);
      document.querySelector('#overlay-primary').focus({preventScroll:true});
    },reduceMotion()?850:2400);
    window.renderIcons(document.querySelector('#game-overlay'));
  },
  startHintTimer(){this.resetIdle()},
  async start(level){
    this.resetResult();GameAudio.stopNarration();
    this.selected=null;this.hint=null;this.busy=false;clearTimeout(this.statusTimer);this.dismissSpeech();
    GameAudio.startMusic();
    try{this.state=await GameAPI.newGame(level);this.showConnection(true);this.updateHud();this.renderBoard();if('requestIdleCallback'in window)window.requestIdleCallback(()=>this.preloadArt(),{timeout:2500});else setTimeout(()=>this.preloadArt(),500);this.status('¡Encuentra tu primera combinación!',2200);document.querySelector('#game-overlay').hidden=true;this.paused=false;document.querySelector('#pause-overlay').hidden=true;this.startHintTimer();return true}
    catch{GameAudio.stopMusic();this.state=null;this.showConnection(false,'backend requerido');window.app.toast('Inicia el servidor Python con: python web_app.py');return false}
  },
  async chooseLevel(level){if(await this.start(level))window.app.navigate('game')}
};window.GameUI=GameUI;
