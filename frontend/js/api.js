const API={
  async request(path,options={}){
    const response=await fetch(`/api${path}`,{headers:{'Content-Type':'application/json'},cache:'no-store',...options});
    if(!response.ok)throw new Error(`Servidor: ${response.status}`);
    return response.json();
  },
  state(){return this.request('/state')},
  newGame(level){return this.request('/new',{method:'POST',body:JSON.stringify({level})})},
  swap(first,second){return this.request('/swap',{method:'POST',body:JSON.stringify({first,second})})},
  shuffle(){return this.request('/shuffle',{method:'POST',body:'{}'})},
  hint(){return this.request('/hint')},
  levels(){return this.request('/levels')},
  settings(values){return this.request('/settings',{method:'POST',body:JSON.stringify(values)})},
  stop(){return this.request('/stop',{method:'POST',body:'{}'})},
  pause(){return this.request('/pause',{method:'POST',body:'{}'})},
  resume(){return this.request('/resume',{method:'POST',body:'{}'})}
};
window.GameAPI=API;
