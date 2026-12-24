/** Without a picture a silhouette stands on the table: head, hat or hood by name, with the initials of the character. */
const heads=['M150 8C176 8 191 28 191 57 191 88 174 110 150 110 126 110 109 88 109 57 109 28 124 8 150 8Z','M92 54C98 46 108 43 114 42 116 20 126 4 150 4 174 4 184 20 186 42 192 43 202 46 208 54 203 62 196 65 189 66 188 92 173 110 150 110 127 110 112 92 111 66 104 65 97 62 92 54Z','M150 2C188 2 208 30 206 70 205 98 194 118 178 130L122 130C106 118 95 98 94 70 92 30 112 2 150 2Z'];
const body='M128 98C127 120 116 130 95 138 69 147 57 161 53 190 46 235 40 285 43 330 45 354 59 372 78 380 74 430 67 480 62 530L93 538C97 565 98 590 98 612 92 622 80 626 71 634L137 634C140 610 142 570 147 540L153 540C158 570 160 610 163 634L229 634C220 626 208 622 202 612 202 590 203 565 207 538L238 530C233 480 226 430 222 380 241 372 255 354 257 330 260 285 254 235 247 190 243 161 231 147 205 138 184 130 173 120 172 98Z';
export const initials=name=>name.trim().split(/\s+/).map(part=>[...part][0]||'').slice(0,2).join('').toUpperCase()||'?';
/** @param {string} name @param {string} color */
export function silhouette(name,color){
 const canvas=document.createElement('canvas');canvas.width=300;canvas.height=640;
 const g=canvas.getContext('2d',{willReadFrequently:true}),kind=[...name].reduce((sum,letter)=>sum*31+letter.charCodeAt(0)>>>0,7)%heads.length,shape=new Path2D(body);shape.addPath(new Path2D(heads[kind]));
 const line=(path,width,style)=>{g.lineWidth=width;g.strokeStyle=style;g.stroke(new Path2D(path));};
 const shade=g.createLinearGradient(0,0,90,640);shade.addColorStop(0,color);shade.addColorStop(.5,'#1d252b');shade.addColorStop(1,'#0b0f12');
 g.fillStyle='#12181c';g.fill(shape);g.globalCompositeOperation='source-atop';g.globalAlpha=.85;g.fillStyle=shade;g.fillRect(0,0,300,640);g.globalAlpha=1;
 const light=g.createRadialGradient(70,120,10,120,200,330);light.addColorStop(0,'#ffffff3d');light.addColorStop(1,'#ffffff00');g.fillStyle=light;g.fillRect(0,0,300,640);
 g.fillStyle=kind===2?'#05080bcc':'#05080b66';g.beginPath();if(kind===2)g.ellipse(150,72,33,43,0,0,7);else g.ellipse(158,76,40,50,0,0,7);g.fill();
 line('M126 116 104 150 150 226 196 150 174 116',7,'#05080b8c');line('M150 226V538',5,'#05080b8c');line('M80 378 118 392M220 378 182 392',5,'#05080b80');
 g.lineWidth=9;g.strokeStyle='#ffffff2e';g.stroke(shape);
 g.font='400 82px Spectral,Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.shadowColor='#000000cc';g.shadowBlur=14;g.fillStyle='#f6ead3';g.fillText(initials(name),150,296);
 return canvas;
}
