const CANDY_FILES=['laptop_unah','platillo','cookie','star','books','coffee','baleada','cap','paw','puma'];
const reduceMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait=(ms)=>new Promise(resolve=>setTimeout(resolve,reduceMotion()?20:ms));

const GameUI={
  state:null,selected:null,hint:null,idleTimer:null,hintTimer:null,statusTimer:null,paused:false,busy:false,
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
    const pct=Math.min(100,Math.floor(s.score/s.target*100));
    document.querySelector('#progress-value').textContent=`${pct}%`;
    document.querySelector('#progress-fill').style.width=`${pct}%`;
    document.querySelector('#stars-row').querySelectorAll('span').forEach((star,i)=>star.classList.toggle('earned',pct>=(i+1)*100/3));
  },
  renderBoard(falls=[]){
    if(!this.state)return;
    const board=document.querySelector('#game-board');board.replaceChildren();
    const fallMap=new Map(falls.map((item)=>[`${item[3]}:${item[1]}`,item]));
    this.state.board.forEach((row,r)=>row.forEach((kind,c)=>{
      const button=document.createElement('button');button.type='button';button.className='tile';
      button.dataset.row=r;button.dataset.col=c;button.setAttribute('role','gridcell');
      if(kind===null){button.classList.add('empty');button.setAttribute('aria-label',`Espacio vacío, fila ${r+1}, columna ${c+1}`)}
      else{
        button.setAttribute('aria-label',`${this.name(kind)}, fila ${r+1}, columna ${c+1}`);
        const img=document.createElement('img');img.src=`/assets/images/candies/${CANDY_FILES[kind]}.png`;img.alt='';img.draggable=false;button.append(img);
      }
      button.addEventListener('click',()=>this.pick(r,c));
      button.addEventListener('keydown',event=>this.tileKey(event,r,c));
      if(this.selected?.[0]===r&&this.selected?.[1]===c)button.classList.add('selected');
      if(this.hint?.some(([hr,hc])=>hr===r&&hc===c))button.classList.add('hint');
      const fall=fallMap.get(`${r}:${c}`);
      if(fall){const styles=getComputedStyle(board);const tileSize=parseFloat(styles.getPropertyValue('--cell'))||48;const gap=parseFloat(styles.rowGap)||5;button.classList.add('falling');button.style.setProperty('--fall-offset',`${(fall[2]-fall[3])*(tileSize+gap)}px`)}
      board.append(button);
    }));
  },
  name(kind){return ['laptop UNAH','platillo','galleta','estrella','libros','café','baleada','birrete','huella de puma','puma'][kind]||'ficha'},
  async pick(r,c){
    if(this.paused||this.busy||this.state?.result!=='playing')return;
    this.resetIdle();this.dismissSpeech();
    if(!this.selected){this.selected=[r,c];this.renderBoard();return}
    if(this.selected[0]===r&&this.selected[1]===c){this.selected=null;this.renderBoard();return}
    const first=this.selected,second=[r,c];
    if(Math.abs(first[0]-r)+Math.abs(first[1]-c)!==1){this.selected=second;this.renderBoard();return}
    const original=this.state;this.selected=null;this.busy=true;this.renderBoard();GameAudio.swap();
    try{
      await this.animateSwap(first,second);
      const result=await GameAPI.swap(first,second);
      if(!result.valid){GameAudio.invalid();await this.animateSwapBack(first,second);this.state=result;this.renderBoard();this.status('Ese intercambio no crea una combinación.');document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`)?.classList.add('invalid');return}
      this.state={...original,board:result.swap_board||original.board};this.renderBoard();
      await this.animateCascades(result.cascades||[]);
      if(result.reshuffled)await this.animateReshuffle(result.board);
      this.state=result;this.hint=null;this.updateHud();this.renderBoard();
      const removed=result.cascades?.reduce((sum,wave)=>sum+wave.removed.length,0)||0;
      const points=result.cascades?.reduce((sum,wave)=>sum+wave.points,0)||0;
      this.status(result.reshuffled?'No quedaban jugadas: mezclamos las fichas.':removed?`¡${removed} fichas destruidas! +${points.toLocaleString('es-HN')} puntos`:'¡Buena combinación!');
      if(result.cascades?.length>1){this.status(`¡COMBO x${result.cascades.length}! +${points.toLocaleString('es-HN')} puntos`);GameAudio.voiceCombo(result.cascades.length)}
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
      GameAudio.clear(wave.combo||1);
      wave.removed.forEach(([r,c])=>document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`)?.classList.add('clearing'));
      this.spawnMatchParticles(wave.removed);
      await wait(310);
      this.state={...this.state,board:wave.after};this.renderBoard(wave.falls||[]);
      if(wave.falls?.length)await wait(270);
      document.querySelectorAll('.tile.falling').forEach(tile=>tile.classList.remove('falling'));
    }
  },
  async animateReshuffle(nextBoard){
    const tiles=[...document.querySelectorAll('#game-board .tile')];
    GameAudio.shuffle();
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
    const palette=['#ffc72c','#ffffff','#48b9f1','#f47c9d','#78d79b'];
    for(const [r,c] of cells){
      const tile=document.querySelector(`.tile[data-row="${r}"][data-col="${c}"]`);if(!tile)continue;
      const rect=tile.getBoundingClientRect();
      for(let i=0;i<5;i++){
        const particle=document.createElement('i');particle.className='match-particle';
        const angle=Math.random()*Math.PI*2,distance=18+Math.random()*32;
        particle.style.setProperty('--x',`${rect.left+rect.width/2}px`);particle.style.setProperty('--y',`${rect.top+rect.height/2}px`);
        particle.style.setProperty('--dx',`${Math.cos(angle)*distance}px`);particle.style.setProperty('--dy',`${Math.sin(angle)*distance}px`);
        particle.style.setProperty('--particle-color',palette[i%palette.length]);document.body.append(particle);
        particle.addEventListener('animationend',()=>particle.remove(),{once:true});
      }
    }
  },
  tileKey(event,r,c){
    let next=null;if(event.key==='ArrowUp')next=[Math.max(0,r-1),c];else if(event.key==='ArrowDown')next=[Math.min(6,r+1),c];else if(event.key==='ArrowLeft')next=[r,Math.max(0,c-1)];else if(event.key==='ArrowRight')next=[r,Math.min(6,c+1)];
    if(next){event.preventDefault();document.querySelector(`.tile[data-row="${next[0]}"][data-col="${next[1]}"]`)?.focus()}else if(event.key==='Enter'||event.key===' ')this.pick(r,c);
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
  handleResult(result){
    if(result!=='won'&&result!=='lost')return;clearTimeout(this.idleTimer);
    const won=result==='won';const mascot=document.querySelector('#overlay-mascot');mascot.src=won?'/assets/images/mascot/puma_victory.png':'/assets/images/mascot/puma_defeat.png';mascot.alt=won?'Puma celebrando la victoria':'Puma triste por perder la partida';document.querySelector('#overlay-icon').innerHTML=window.icon(won?'trophy':'info');
    document.querySelector('#overlay-eyebrow').textContent=won?'NIVEL COMPLETADO':'FIN DE PARTIDA';
    document.querySelector('#overlay-title').textContent=won?'¡Lo lograste!':'¡Sigue intentando!';
    document.querySelector('#overlay-copy').textContent=won?'Superaste la meta. ¿Listo para el siguiente nivel?':'Se acabaron los movimientos. Prueba otra vez para superar la meta.';
    document.querySelector('#overlay-primary').textContent=won?'Siguiente nivel':'Reintentar';
    document.querySelector('#overlay-primary').dataset.next=won?'next':'retry';document.querySelector('#game-overlay').hidden=false;
    window.renderIcons(document.querySelector('#game-overlay'));
  },
  startHintTimer(){this.resetIdle()},
  async start(level){
    this.selected=null;this.hint=null;this.busy=false;clearTimeout(this.statusTimer);this.dismissSpeech();
    try{this.state=await GameAPI.newGame(level);this.showConnection(true);this.updateHud();this.renderBoard();this.status('¡Encuentra tu primera combinación!',2200);document.querySelector('#game-overlay').hidden=true;this.paused=false;document.querySelector('#pause-overlay').hidden=true;this.startHintTimer();return true}
    catch{this.state=null;this.showConnection(false,'backend requerido');window.app.toast('Inicia el servidor Python con: python web_app.py');return false}
  },
  async chooseLevel(level){if(await this.start(level))window.app.navigate('game')}
};window.GameUI=GameUI;
