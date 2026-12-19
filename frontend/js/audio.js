const GameAudio={
  context:null,noiseBuffer:null,music:null,musicWanted:false,lastTrack:null,recentLines:[],
  musicPending:false,musicNotice:false,musicFailures:0,
  volume:Number(localStorage.getItem('unah-crush-effects-volume')??.9),enabled:localStorage.getItem('unah-crush-effects-enabled')!=='false',
  musicVolume:Number(localStorage.getItem('unah-crush-music-volume')??.35),musicEnabled:localStorage.getItem('unah-crush-music-enabled')!=='false',
  unlock(){this.ensure();if(this.musicWanted&&this.music?.paused)this.playMusic()},
  playMusic(){
    if(!this.musicWanted||!this.musicEnabled||!this.musicVolume||!this.music||this.musicPending)return;
    this.music.volume=this.musicVolume;this.musicPending=true;
    Promise.resolve(this.music.play()).then(()=>{this.musicNotice=false;this.musicFailures=0})
      .catch(error=>{
        if(error.name==='NotAllowedError'&&!this.musicNotice){
          this.musicNotice=true;window.app?.toast?.('Toca la pantalla para activar la música.');
        }
      }).finally(()=>{this.musicPending=false});
  },
  selectMusic(){
    const tracks=window.GAME_TRACKS||[];if(!tracks.length)return;
    const choices=tracks.filter(track=>track!==this.lastTrack);const pool=choices.length?choices:tracks;
    const track=pool[Math.floor(Math.random()*pool.length)];this.lastTrack=track;
    this.music.pause();this.music.src=window.pumaAsset('/assets/sounds/music/'+encodeURIComponent(track));
    this.playMusic();
  },
  startMusic(){
    if(!this.music){
      this.music=new Audio();this.music.preload='none';this.music.loop=true;
      this.music.addEventListener('error',()=>{
        if(this.musicWanted&&++this.musicFailures<3){
          setTimeout(()=>{if(this.musicWanted)this.selectMusic()},250);
        }
      });
    }
    this.musicWanted=true;this.musicFailures=0;this.selectMusic();
  },
  pauseMusic(){this.musicWanted=false;this.music?.pause()},
  resumeMusic(){this.musicWanted=true;this.playMusic()},
  stopMusic(){this.musicWanted=false;if(this.music){this.music.pause();this.music.removeAttribute('src');this.music.load()}},
  configureMusic(volume,enabled){
    this.musicVolume=Math.max(0,Math.min(1,volume));this.musicEnabled=enabled;
    localStorage.setItem('unah-crush-music-volume',String(this.musicVolume));
    localStorage.setItem('unah-crush-music-enabled',String(enabled));
    if(this.music){this.music.volume=this.musicVolume;if(!enabled||!this.musicVolume)this.music.pause();else this.playMusic()}
  },
  ensure(){const AudioContext=window.AudioContext||window.webkitAudioContext;if(!AudioContext||!this.enabled||this.volume<=0)return null;this.context??=new AudioContext();if(this.context.state==='suspended')this.context.resume().catch(()=>{});return this.context},
  tone({frequency=440,endFrequency=frequency,duration=.12,wave='sine',gain=.18,delay=0}){const context=this.ensure();if(!context)return;const start=context.currentTime+delay,osc=context.createOscillator(),amp=context.createGain();osc.type=wave;osc.frequency.setValueAtTime(Math.max(30,frequency),start);osc.frequency.exponentialRampToValueAtTime(Math.max(30,endFrequency),start+duration);amp.gain.setValueAtTime(.0001,start);amp.gain.exponentialRampToValueAtTime(Math.max(.0002,Math.min(.9,gain*this.volume*1.7)),start+.012);amp.gain.exponentialRampToValueAtTime(.0001,start+duration);osc.connect(amp).connect(context.destination);osc.onended=()=>{osc.disconnect();amp.disconnect()};osc.start(start);osc.stop(start+duration+.02)},
  swap(){this.tone({frequency:310,endFrequency:520,duration:.09,wave:'triangle',gain:.13})},
  invalid(){this.tone({frequency:230,endFrequency:105,duration:.19,wave:'sawtooth',gain:.1})},
  shuffle(){this.tone({frequency:390,endFrequency:260,duration:.3,wave:'triangle',gain:.12});this.tone({frequency:520,endFrequency:740,duration:.24,wave:'sine',gain:.12,delay:.28})},
  clear(combo=1){const pitch=Math.min(1.7,1+(combo-1)*.16);this.tone({frequency:590*pitch,endFrequency:920*pitch,duration:.17,wave:'sine',gain:.18});this.tone({frequency:880*pitch,endFrequency:1120*pitch,duration:.11,wave:'triangle',gain:.1,delay:.075})},
  special(activation=false){
    if(activation){this.tone({frequency:180,endFrequency:48,duration:.32,wave:'triangle',gain:.24});this.tone({frequency:780,endFrequency:250,duration:.22,wave:'sine',gain:.14,delay:.03})}
    else{this.tone({frequency:520,endFrequency:1040,duration:.19,wave:'triangle',gain:.16});this.tone({frequency:780,endFrequency:1300,duration:.16,wave:'sine',gain:.12,delay:.08})}
  },
  noise({duration=.25,from=1800,to=180,gain=.2,delay=0,filter='bandpass'}={}){
    const context=this.ensure();if(!context)return;
    if(!this.noiseBuffer){
      this.noiseBuffer=context.createBuffer(1,context.sampleRate,context.sampleRate);
      const data=this.noiseBuffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    const start=context.currentTime+delay,source=context.createBufferSource(),eq=context.createBiquadFilter(),amp=context.createGain();
    source.buffer=this.noiseBuffer;eq.type=filter;eq.frequency.setValueAtTime(from,start);
    eq.frequency.exponentialRampToValueAtTime(to,start+duration);
    amp.gain.setValueAtTime(.0001,start);amp.gain.exponentialRampToValueAtTime(Math.max(.0002,Math.min(.9,gain*this.volume*1.8)),start+.008);
    amp.gain.exponentialRampToValueAtTime(.0001,start+duration);
    source.connect(eq).connect(amp).connect(context.destination);source.start(start);source.stop(start+duration);
    source.onended=()=>{source.disconnect();eq.disconnect();amp.disconnect()};
  },
  activate(type,index=0){
    if(index>3)return;
    if(type==='color'){
      for(let i=0;i<4;i++)this.noise({duration:.055,from:4200-i*550,to:700,gain:.16,delay:i*.065,filter:'highpass'});
      this.tone({frequency:170,endFrequency:55,duration:.36,wave:'triangle',gain:.2});
    }else if(type==='area'||type==='cross'){
      this.noise({duration:.42,from:1900,to:65,gain:.55,filter:'lowpass'});
      this.tone({frequency:170,endFrequency:38,duration:.38,wave:'sine',gain:.48});
      if(type==='cross')this.noise({duration:.25,from:3500,to:250,gain:.35,delay:.08});
    }else{
      this.noise({duration:.22,from:type==='horizontal'?2800:1800,to:350,gain:.19});
      this.tone({frequency:type==='horizontal'?780:480,endFrequency:type==='horizontal'?220:1050,duration:.22,wave:'triangle',gain:.16});
    }
  },
  voiceBuffers:new Map(),voiceSource:null,voiceSerial:0,voiceUntil:0,lastVoice:null,
  voiceBags:new Map(),voiceHistory:[],
  voiceAlternates:{
    combo:['te_luciste','que_barbaro'],chain:['que_jugadon','que_espectaculo'],
    epic:['andas_encendido','puma_imparable'],area:['no_quedo_ni_una'],
    line:['volaron_las_fichas','con_toda_la_fuerza','impacto_total'],
    color:['que_jugadon','pura_garra_catracha'],win:['que_espectaculo','pura_garra_catracha','puma_imparable','que_jugadon'],
    loss:['bien_jugado','buen_movimiento','a_buscar_nuevas_combinaciones'],
    shuffle:['se_viene_lo_grande','esto_se_esta_poniendo_bueno']
  },
  nextVoice(group,choices){
    let bag=this.voiceBags.get(group);
    if(!bag?.length){
      bag=choices.slice();
      for(let i=bag.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]]}
      this.voiceBags.set(group,bag);
    }
    let index=bag.findIndex(name=>name!==this.lastVoice&&!this.voiceHistory.includes(name));
    if(index<0)index=bag.findIndex(name=>name!==this.lastVoice);
    if(index<0&&choices.length>1){
      const alternatives=choices.filter(name=>name!==this.lastVoice);
      return alternatives[Math.floor(Math.random()*alternatives.length)];
    }
    return bag.splice(Math.max(0,index),1)[0];
  },
  async loadClip(url){
    const context=this.ensure();if(!context)return null;
    if(!this.voiceBuffers.has(url)){
      const pending=(async()=>{
        for(let attempt=0;attempt<2;attempt++){
          try{
            const response=await fetch(window.pumaAsset(url));
            if(!response.ok)throw new Error('Audio unavailable');
            return await context.decodeAudioData(await response.arrayBuffer());
          }catch{}
        }
        this.voiceBuffers.delete(url);return null;
      })();
      this.voiceBuffers.set(url,pending);
    }
    return this.voiceBuffers.get(url);
  },
  async narrate(group,priority=false){
    if(!this.enabled||this.volume<.05||document.hidden)return;
    if(!priority&&Date.now()<this.voiceUntil)return;
    const voices=window.PUMA_VOICES||{};
    const choices=[...new Set([...(voices[group]||[]),...(this.voiceAlternates[group]||[]).map(name=>name+'.mp3')])];
    if(!choices.length)return;
    const name=this.nextVoice(group,choices);
    this.stopNarration();const serial=this.voiceSerial;
    const buffer=await this.loadClip('/assets/sounds/voices/'+name);
    if(!buffer||serial!==this.voiceSerial||!this.enabled||document.hidden)return;
    const context=this.ensure();if(!context)return;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;gain.gain.value=Math.min(1,this.volume);
    source.connect(gain).connect(context.destination);this.voiceSource=source;this.lastVoice=name;
    this.voiceHistory.push(name);if(this.voiceHistory.length>10)this.voiceHistory.shift();
    this.voiceUntil=Date.now()+buffer.duration*1000+900;
    source.onended=()=>{source.disconnect();gain.disconnect();if(this.voiceSource===source)this.voiceSource=null};
    source.start();
  },
  voiceCombo(combo){if(combo>=2)this.narrate(combo>=4?'epic':'chain')},
  async resultSound(won){
    if(!this.enabled||this.volume<=0)return;
    const serial=this.voiceSerial;
    const buffer=await this.loadClip('/assets/sounds/sfx/'+(won?'victoria':'derrota')+'.wav');
    if(!buffer||serial!==this.voiceSerial||!this.enabled||document.hidden)return;
    const context=this.ensure();if(!context)return;
    const source=context.createBufferSource(),gain=context.createGain();
    source.buffer=buffer;gain.gain.value=this.volume*.8;
    source.connect(gain).connect(context.destination);source.onended=()=>{source.disconnect();gain.disconnect()};source.start();
  },
  stopNarration(){
    this.voiceSerial++;this.voiceUntil=0;
    if(this.voiceSource){try{this.voiceSource.stop()}catch{}this.voiceSource=null}
  },
  configure(volume,enabled){if(Number.isFinite(volume))this.volume=Math.max(0,Math.min(1,volume));if(typeof enabled==='boolean')this.enabled=enabled;localStorage.setItem('unah-crush-effects-volume',String(this.volume));localStorage.setItem('unah-crush-effects-enabled',String(this.enabled));if(!this.enabled)this.stopNarration()}
};window.GameAudio=GameAudio;
for(const event of ['pointerdown','touchend','click','keydown'])document.addEventListener(event,()=>GameAudio.unlock(),{capture:true,passive:true});
