const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
global.window=global;
for(const name of ['engine','university-game']){
  vm.runInThisContext(fs.readFileSync('frontend/js/'+name+'.js','utf8'));
}

test('etapas y generación reproducible',()=>{
  const expected=[[1,'ice'],[10,'ice'],[11,'food'],[25,'food'],[26,'exam'],[40,'exam'],
    [41,'dog'],[55,'dog'],[56,'belt'],[70,'belt'],[71,'diploma'],[200,'diploma']];
  const game=new UniversityGame();
  for(const [level,kind] of expected){
    const first=game.newGame(level);
    assert.equal(first.challenge.kind,kind);
    assert.deepEqual(game.newGame(level),first);
    assert.equal(game.lines().length,0);
    assert.ok(game.hint());
  }
});

test('bloqueos adyacentes y exámenes directos',()=>{
  const game=new UniversityGame();
  function fixture(kind,r,c,hp){
    game.newGame(kind==='exam'?26:1);
    game.config.kind=kind;game.progress=0;game.pending=[];game.preferred=[];
    game.grid=Array.from({length:7},(_,y)=>Array.from({length:7},(_,x)=>(y*2+x)%5));
    game.grid[3][1]=game.grid[3][2]=game.grid[3][3]=0;
    game.obstacles=[{kind,r,c,hp,max:hp}];
    if(kind!=='exam')game.grid[r][c]=null;
  }
  fixture('ice',2,2,2);
  let wave=game.wave();
  assert.equal(wave.damage[0].hp,1);
  assert.equal(game.progress,0);
  fixture('dog',2,2,1);wave=game.wave();
  assert.equal(wave.damage[0].hp,0);assert.equal(game.progress,1);
  fixture('exam',2,2,3);wave=game.wave();assert.equal(wave.damage.length,0);
  fixture('exam',3,2,3);wave=game.wave();assert.equal(wave.damage[0].hp,2);
});

test('los títulos sobreviven a poderes y se entregan al llegar abajo',()=>{
  const game=new UniversityGame();game.newGame(71);
  game.grid=Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>(r*2+c)%5));
  game.grid[6][2]=50;
  assert.deepEqual(game.deliver(),[[6,2]]);
  assert.equal(game.progress,1);
  game.collapse();assert.ok(game.grid.every(row=>row.every(v=>v!==null)));
});

test('movimientos y mezclas mantienen tableros jugables',()=>{
  const game=new UniversityGame();
  for(let level=1;level<=100;level++){
    game.newGame(level);
    for(let turn=0;turn<8&&game.result==='playing';turn++){
      const hint=game.hint();assert.ok(hint);
      const result=game.swap(...hint);assert.equal(result.valid,true);
      assert.equal(game.lines().length,0);
    }
  }
});

test('hielo y pastelitos requieren tres impactos antes de liberarse',()=>{
  for(const kind of ['ice','food']){
    const game=new UniversityGame();game.newGame(kind==='ice'?1:11);
    game.config.kind=kind;game.progress=0;game.pending=[];game.preferred=[];
    game.obstacles=[{r:2,c:2,kind,hp:3,max:3}];
    for(const hp of [2,1,0]){
      game.grid=Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>(r*2+c)%5));
      game.grid[3][1]=game.grid[3][2]=game.grid[3][3]=0;
      game.grid[2][2]=null;
      const wave=game.wave();
      assert.equal(wave.damage[0].hp,hp);
      assert.equal(game.progress,hp===0?1:0);
    }
    assert.equal(game.obstacles.length,0);
  }
});
