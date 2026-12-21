function landscape(){
 const cols=192,rows=66,values=new Uint8Array(cols*rows);
 let seed=111;
 function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const sin=Math.sin,abs=Math.abs;
 for(let y=0;y<rows;y++){
  for(let x=0;x<cols;x++){
   const noise=random()-.5;
   const sun=Math.hypot(x-127,(y-21)*2)<17;
   let v=sun?6:Math.min(63,48+y*.84+noise*11);
   if(y>10&&y<18&&sin(y*3+x*.045)+sin(.12*x+y)>.92)v=61;
   const far=33+4*sin(x*.07)+3*sin(x*.19)+noise*2;
   const peak=12+abs(x-64)*.43+sin(x*.28)+sin(x*.7)*.7+noise;
   if(y>far)v=41+noise*11;
   if(y>peak){
    const ridge=sin((x-64)/(y-9)*19)+sin(x*.73);
    v=(x>64?35:19)+ridge*5+noise*14;
    if(y<21+ridge*2+noise*4)v=60;
   }
   if(y>38+sin(x*.052)*4+sin(x*.13)+noise*3)v=18+noise*16;
   if(y>43){
    const glint=abs(x-127+sin(y)*6)<(y-39)*random();
    v=glint?62:46+sin(y*18+x*.16)*7+noise*15;
    if(y>54&&abs(x-64)<(66-y)*4)v-=8;
   }
   values[y*cols+x]=Math.max(0,Math.min(63,v));
  }
 }
 for(let x=0;x<cols;x++){
  const edge=Math.min(x,cols-x);
  if(edge>50)continue;
  const base=62-edge*.27;
  const height=Math.floor((1-edge/52)*(8+random()*23));
  for(let y=0;y<height;y++){
   const width=Math.floor(y*.22*random()+.5);
   for(let dx=-width;dx<=width;dx++)
    if(x+dx>=0&&x+dx<cols)values[Math.floor(base-height+y)*cols+x+dx]=random()*12;
  }
  for(let y=Math.floor(base);y<rows;y++)values[y*cols+x]=random()*13;
 }
 return values;
}
function editor(){
 const template=document.documentElement.cloneNode(true);
 $('make').hidden=true;
 template.querySelector('#editor').remove();
 template.querySelector('#make').remove();
 template.querySelector('#maker').remove();
 const video=document.createElement('video');
 video.muted=true;
 video.playsInline=true;
 video.preload='auto';
 const small=document.createElement('canvas');
 const scan=small.getContext('2d',{willReadFrequently:true});
 const preview=$('sample').getContext('2d');
 let turns=0,url='',busy=false,cancel=false;
 document.body.classList.add('editing');
 $('editor').hidden=false;
 $('palette').append(palette);
 const lake=landscape();
 repaint=()=>draw(0,lake,192,66,preview);
 repaint();
 const status=text=>$('status').textContent=text;
 function readFrame(){
  const w=small.width,h=small.height;
  scan.imageSmoothingQuality="high";
  scan.setTransform(1,0,0,1,w/2,h/2);
  scan.rotate(turns*Math.PI/2);
  const a=turns%2?h:w,b=turns%2?w:h;
  scan.drawImage(video,-a/2,-b/2,a,b);
  const pixels=scan.getImageData(0,0,w,h).data;
  const levels=new Uint8Array(w*h);
  for(let i=0;i<levels.length;i++){
   const j=4*i;
   levels[i]=(pixels[j]*54+pixels[j+1]*183+pixels[j+2]*19)>>10;
  }
  return levels;
 }
 function showSample(){
  const ratio=turns%2?video.videoHeight/video.videoWidth:video.videoWidth/video.videoHeight;
  small.width=Math.max(1,Math.round(192*Math.min(1,ratio)));
  small.height=Math.max(1,Math.round(96/Math.max(1,ratio)));
  $('sample').width=small.width*10;
  $('sample').height=small.height*20;
  const still=readFrame();
  repaint=()=>draw(0,still,small.width,small.height,preview);
  repaint();
  $('fields').hidden=false;
  $('example').hidden=true;
  $('caption').textContent='Your print';

  $('sample').hidden=false;
  $('generate').disabled=false;
  $('rotate').hidden=false;
  status('Select the filename to change clips.');
 }
 $('rotate').onclick=()=>{turns=(turns+1)%4;showSample()};
 $('file').onchange=()=>{
  const file=$('file').files[0];
  if(!file)return;
  $('file').value='';
  $('filename').textContent=file.name;
  $('generate').disabled=true;
  $('rotate').hidden=true;
  $('fields').hidden=true;

  status('Reading clip…');
  turns=0;
  if(url)URL.revokeObjectURL(url);
  url=URL.createObjectURL(file);
  video.onerror=()=>{if(!busy)status('This clip could not be read. Try an H.264 MP4.')};
  video.onloadeddata=()=>{
   if(!video.videoWidth||!Number.isFinite(video.duration)||video.duration<=0)
    return status('Choose a video with a known length.');
   if(video.duration>60.01)return status('Choose a clip up to 60 seconds long.');
   showSample();
  };
  video.src=url;
 };
 function seek(t){
  if(Math.abs(video.currentTime-t)<.0001&&!video.seeking)return Promise.resolve();
  return new Promise((resolve,reject)=>{
   const timeout=setTimeout(fail,10000);
   function stop(){clearTimeout(timeout);video.onseeked=video.onerror=null}
   function fail(){stop();reject(Error('Could not read a frame'))}
   video.onseeked=()=>{stop();resolve()};
   video.onerror=fail;
   video.currentTime=t;
  });
 }
 function message(id,heading){
  const line=$(id).value.trim().replace(/\n{3,}/g,'\n\n');
  return line?[heading,line]:null;
 }
 $('generate').onclick=async()=>{
  if(busy){cancel=true;return}
  busy=true;cancel=false;
  const fields=['file','greeting','before','after','rotate'];
  fields.forEach(id=>$(id).disabled=true);
  $('generate').textContent='Cancel';
  const cols=small.width, rows=small.height, fps=20;
  const count=Math.max(1,Math.round(video.duration*fps));
  const frames=new Uint8Array(count*cols*rows);
  const settings={greeting:$('greeting').value.trim(),color:ink,cols,rows,fps,before:message('before','A little note'),after:message('after','Just for you')};
  try{
   for(let n=0;n<count;n++){
    if(cancel){status('Conversion cancelled.');return}
    await seek(n/fps);
    frames.set(readFrame(),n*cols*rows);
    if(n%4===0){
     status('Drawing characters… '+Math.round(100*n/count)+'%');
     draw(n,frames,cols,rows,preview);
    }
   }
   if(cancel)return;
   status('Ready.');
   $('editor').hidden=true;
   window.scrollTo(0,0);
   document.body.classList.remove('editing');
   $('make').hidden=false;
   $('make').textContent='← Edit';
   $('make').onclick=e=>{
    e.preventDefault();
    $('postcard').hidden=true;
    $('surface').onpointermove=$('surface').onpointerdown=$('surface').onkeydown=null;
    $('palette').append(palette);
    $('count').textContent='';
    $('editor').hidden=false;
    $('export').hidden=true;
    $('export').onclick=null;
    $('make').hidden=true;
    $('make').onclick=null;
    showSample();
    window.scrollTo(0,0);
   };
   $('export').hidden=false;
   $('export').onclick=()=>saveGift(template,{...settings,color:ink},frames);
   settings.color=ink;
   playNote(settings,frames);
  }catch(err){
   console.error(err);
   status('Could not convert this clip. Try a shorter H.264 MP4.');
  }finally{
   busy=false;
   fields.forEach(id=>$(id).disabled=false);
   $('generate').textContent='Create postcard →';
  }
 };
}

// Only sampled brightness levels and notes go into the standalone player.
function saveGift(template,settings,frames){
 const html=template.cloneNode(true);
 const payload=document.createElement('script');
 payload.type='application/octet-stream';
 payload.id='payload';
 const header=new TextEncoder().encode(JSON.stringify(settings)+'\n');
 const bytes=new Uint8Array(header.length+frames.length);
 bytes.set(header);bytes.set(frames,header.length);
 const parts=[];
 for(let i=0;i<bytes.length;i+=24576)
  parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
 payload.textContent=parts.join('');
 html.querySelector('main').after(payload);
 const blob=new Blob(['<!doctype html>\n',html.outerHTML],{type:'text/html;charset=utf-8'});
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download='typeprint.html';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
