/** Sound and feel of the dice, computed on the device. Browsers allow both only after the first touch. */
export function createDiceSound(){
 let audio=null,quiet=false;
 const wake=()=>{if(!audio&&typeof AudioContext!=='undefined')audio=new AudioContext();if(audio?.state==='suspended')void audio.resume();};
 return {
  /** Call it inside a click or key press. */
  wake,
  mute(value){quiet=value;},
  /** A short hit: hard (die on die) or soft (velvet). `strength` 0 to 1. */
  hit(strength,hard){
   if(quiet||!audio||audio.state!=='running'||strength<.02)return;
   const now=audio.currentTime,noise=audio.createBuffer(1,audio.sampleRate*.06,audio.sampleRate),data=noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.exp(-i/(hard?90:260));
   const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();source.buffer=noise;source.playbackRate.value=.85+Math.random()*.3;
   filter.type=hard?'bandpass':'lowpass';filter.frequency.value=hard?2900+Math.random()*900:520+Math.random()*180;filter.Q.value=hard?2.2:.6;gain.gain.value=strength*(hard?.7:.9);
   source.connect(filter).connect(gain).connect(audio.destination);source.start(now);
  },
  /** @param {number|number[]} pattern */
  shake(pattern){if(!quiet&&navigator.userActivation?.hasBeenActive)navigator.vibrate?.(pattern);},
  dispose(){if(audio)void audio.close();audio=null;},
 };
}
