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
 cats();
 const font=Promise.all([fetch('jersey.woff2').then(r=>r.blob()),fetch('OFL.txt').then(r=>r.text())]).then(async([blob,license])=>{
  const data=await new Promise(resolve=>{const f=new FileReader();f.onload=()=>resolve(f.result);f.readAsDataURL(blob)});
  const style=template.querySelector('style');
  style.textContent=style.textContent.replace('jersey.woff2',data)+'\n/* '+license+' */';
 });
 const status=text=>$('status').textContent=text;
 // Keep the crop center in original video coordinates across quarter turns.
 let zoom=1,cx=.5,cy=.5,drag=null;
 function resetCrop(){
  zoom=1;cx=cy=.5;drag=null;
  $('zoom').value=100;
 }
 function refreshCrop(){
  const inset=.5/zoom;
  cx=Math.min(1-inset,Math.max(inset,cx));
  cy=Math.min(1-inset,Math.max(inset,cy));
  const label=zoom.toFixed(2)+'×';
  $('factor').textContent=label;
  $('zoom').setAttribute('aria-valuetext',label);
  $('sample').classList.toggle('movable',zoom>1);
  const still=readFrame();
  repaint=()=>draw(0,still,small.width,small.height,preview);
  repaint();
 }
 $('zoom').oninput=()=>{zoom=Number($('zoom').value)/100;refreshCrop()};
 $('resetZoom').onclick=()=>{resetCrop();refreshCrop()};
 const sample=$('sample');
 sample.onpointerdown=e=>{
  if(busy||zoom===1||!e.isPrimary)return;
  sample.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,cx,cy};
 };
 sample.onpointermove=e=>{
  if(!drag||busy||!e.isPrimary)return;
  const scale=Math.min(sample.clientWidth/small.width,sample.clientHeight/(2*small.height));
  const dx=(e.clientX-drag.x)/(scale*small.width*zoom);
  const dy=(e.clientY-drag.y)/(scale*2*small.height*zoom);
  cx=drag.cx-[dx,dy,-dx,-dy][turns];
  cy=drag.cy-[dy,-dx,-dy,dx][turns];
  refreshCrop();
 };
 sample.onlostpointercapture=()=>{drag=null};
 function readFrame(){
  const w=small.width,h=small.height;
  scan.imageSmoothingQuality="high";
  scan.setTransform(1,0,0,1,w/2,h/2);
  scan.rotate(turns*Math.PI/2);
  const a=turns%2?h:w,b=turns%2?w:h;
  const sw=video.videoWidth/zoom,sh=video.videoHeight/zoom;
  scan.drawImage(video,cx*video.videoWidth-sw/2,cy*video.videoHeight-sh/2,sw,sh,-a/2,-b/2,a,b);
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
  refreshCrop();
  $('fields').hidden=false;
  $('proof').hidden=false;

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
  $('proof').hidden=true;

  status('Reading clip…');
  turns=0;resetCrop();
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
  const fields=['file','greeting','before','after','sender','rotate','zoom','resetZoom'];
  fields.forEach(id=>$(id).disabled=true);
  $('generate').textContent='Cancel';
  const cols=small.width, rows=small.height, fps=20;
  const count=Math.max(1,Math.round(video.duration*fps));
  const frames=new Uint8Array(count*cols*rows);
  const sender=$('sender').value.trim();
  const settings={signature:sender?'— '+sender:'',greeting:$('greeting').value.trim(),color:ink,cols,rows,fps,before:message('before','A little note'),after:message('after','Just for you')};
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
   await font;
   status('Ready.');
   $('editor').hidden=true;
   window.scrollTo(0,0);
   document.body.classList.remove('editing');
   $('make').hidden=false;
   $('make').textContent='← Edit';
   $('make').onclick=e=>{
    e.preventDefault();
    dispose();
    $('palette').append(palette);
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
   $('generate').textContent='Preview letter';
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
 link.download='cat-mail.html';
 link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
