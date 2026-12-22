export class AudioFX {
  constructor(){this.context=null;this.volume=.35;this.enabled=true;}
  start(){if(!this.context) this.context=new AudioContext(); if(this.context.state==='suspended') this.context.resume();}
  tone(freq=220,duration=.08,type='square',gain=.08) {
    if(!this.enabled || !this.context || document.hidden) return;
    const c=this.context, o=c.createOscillator(), g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,c.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(30,freq*.55),c.currentTime+duration);
    g.gain.setValueAtTime(gain*this.volume,c.currentTime);
    g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+duration);
    o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+duration);
  }
  shoot(){this.tone(155,.09,'sawtooth',.16);}
  hit(){this.tone(850,.055,'sine',.12);}
  pickup(){this.tone(620,.16,'triangle',.1);}
}
