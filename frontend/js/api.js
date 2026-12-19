// La interfaz usa el motor del dispositivo para resolver cada movimiento al instante.
const matchGame=new UniversityGame();
const API={
  async state(){return matchGame.state()},
  async newGame(level){return matchGame.newGame(level)},
  async swap(first,second){return matchGame.swap(first,second)},
  async shuffle(){const before=matchGame.copy();const reshuffled=matchGame.result==='playing'&&matchGame.reshuffle(true);return {reshuffled,shuffle_before:before,...matchGame.state()}},
  async hint(){return {move:matchGame.hint()}},
  async levels(){return {stages:window.UniversityStages.map(s=>({...s,end:Number.isFinite(s.end)?s.end:null}))}},
  async settings(){return matchGame.state()},
  async stop(){return {ok:true}},
  async pause(){return {ok:true}},
  async resume(){return {ok:true}}
};
window.GameAPI=API;
