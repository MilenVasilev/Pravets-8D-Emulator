// Loads every program in js/data.js headlessly, prints its first screen and saves
// software/thumbs/<id>.png.  Usage: node tools/test_all.js [id] [frames]
const fs=require('fs'),zlib=require('zlib'),vm=require('vm');
global.CPU6502=require(__dirname+'/../js/cpu6502.js').CPU6502;
global.PravetzDiskController=require(__dirname+'/../js/disk.js').PravetzDiskController;
const {Pravetz8D}=require(__dirname+'/../js/machine.js');
const ctx={}; vm.runInNewContext(fs.readFileSync(__dirname+'/../js/data.js','utf8')+';this.SOFTWARE=SOFTWARE;this.ROM=PRAVETZ_ROM_B64;this.PROM=DISK_PROM_B64;',ctx);
const rom=Buffer.from(ctx.ROM,'base64'), prom=Buffer.from(ctx.PROM,'base64');
function crc32(b){let c,crc=0xFFFFFFFF;for(let n=0;n<b.length;n++){c=(crc^b[n])&0xFF;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return (crc^0xFFFFFFFF)>>>0;}
function chunk(t,d){const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(td));return Buffer.concat([l,td,c]);}
function png(px,W,H){const raw=Buffer.alloc((W*3+1)*H);for(let y=0;y<H;y++){raw[y*(W*3+1)]=0;for(let x=0;x<W;x++){const p=px[y*W+x],o=y*(W*3+1)+1+x*3;raw[o]=p&255;raw[o+1]=(p>>8)&255;raw[o+2]=(p>>16)&255;}}
 const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);}
const only=process.argv[2];
fs.mkdirSync(__dirname+'/../software/thumbs',{recursive:true});
for(const it of ctx.SOFTWARE){ if(only&&only!==it.id)continue;
  const m=new Pravetz8D(new Uint8Array(rom), new Uint8Array(prom)); m.reset(true); const cm=m.buildCharMap();
  const press=(r,c,s)=>{if(s)m.setKey(4,4,true);m.setKey(r,c,true);for(let i=0;i<3;i++)m.runFrame();m.clearKeys();for(let i=0;i<3;i++)m.runFrame();};
  const type=s=>{for(const ch of s){if(ch==='\n'){press(7,5);continue;}const k=cm.get(ch);press(k[0],k[1],k[2]);}};
  for(let i=0;i<180;i++)m.runFrame();
  let f=0, info;
  if(it.type==='disk'){
    const img=new Uint8Array(Buffer.from(it.data,'base64'));
    if(it.drive==='B'){m.insertDisk(0,new Uint8Array(Buffer.from(ctx.SOFTWARE.find(p=>p.id==='dos130').data,'base64')),'dos',false);m.insertDisk(1,img,it.id,false);}
    else m.insertDisk(0,img,it.id,false);
    type('CALL#320\n'); for(;f<1500;f++)m.runFrame();
    type((it.cmd||'DIR')+'\n'); for(let i=0;i<(it.cmd&&it.cmd[0]==='-'?1200:300);i++)m.runFrame();
    info='disk track '+(m.fdc.drives[0].halfTrack>>1);
  } else {
    m.insertTape(new Uint8Array(Buffer.from(it.data,'base64')));
    type('CLOAD""\n'); while(m.tapePos<m.tape.length && f<3000){m.runFrame();f++;}
    for(let i=0;i<150;i++)m.runFrame();
    if(it.run){type(it.run+'\n');}
    for(let i=0;i<+(process.argv[3]||250);i++)m.runFrame();
    info='tape '+m.tapePos+'/'+m.tape.length;
  }
  let s='';for(let r=0;r<28;r++){let l='';for(let c=0;c<40;c++){const b=m.ram[0xBB80+r*40+c]&0x7f;l+=b<32?' ':String.fromCharCode(b);}if(l.trim())s+=l.trimEnd()+'\n';}
  console.log('=== '+it.id+' '+info+' frames '+f+' hires '+m.hires);
  if(!m.hires) console.log(s.replace(/[a-z`{|}~]/g,ch=>'ЮАБЦДЕФГХИЙКЛМНОПЯРСТУЖВЬЪЗШЭЩЧ'[ch.charCodeAt(0)-0x60]));
  fs.writeFileSync(__dirname+'/../software/thumbs/'+it.id+".png",png(m.pixels,240,224));
}
