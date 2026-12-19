const Settings={
  initialized:false,
  async init(){
    const music=document.querySelector('#music-volume'),effects=document.querySelector('#effects-volume');
    const musicToggle=document.querySelector('#music-toggle'),effectsToggle=document.querySelector('#effects-toggle');
    music.value=Math.round(GameAudio.musicVolume*100);effects.value=Math.round(GameAudio.volume*100);
    musicToggle.checked=GameAudio.musicEnabled;effectsToggle.checked=GameAudio.enabled;
    if(this.initialized)return;
    this.initialized=true;
    for(const el of [music,effects])el.addEventListener('input',()=>this.send());
    for(const el of [musicToggle,effectsToggle])el.addEventListener('change',()=>this.send());
    document.querySelector('#music-button').addEventListener('click',()=>{
      musicToggle.checked=!GameAudio.musicEnabled;this.send();
    });
    document.querySelector('#voice-preview').addEventListener('click',()=>GameAudio.narrate('combo',true));
  },
  send(){
    GameAudio.configureMusic(Number(document.querySelector('#music-volume').value)/100,document.querySelector('#music-toggle').checked);
    GameAudio.configure(Number(document.querySelector('#effects-volume').value)/100,document.querySelector('#effects-toggle').checked);
  }
};window.GameSettings=Settings;
