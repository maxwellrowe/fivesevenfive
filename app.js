const iconPaths = {
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 bookmark:'<path d="M6 3h12v18l-6-4-6 4z"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
 reply:'<path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.8-5A9 9 0 1 1 21 11Z"/>'
};
function icon(name){return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name]}</svg>`}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let state={posts:[],liked:[],saved:[],following:[]};let poets=[];let postBusy=false;
let view='home',tab='all',replyTo=null,threadId=null,threadPosts=[],threadRequest=0,mentionRequest=0;let attachment=null,imageBusy=false,imageRequest=0;const $=s=>document.querySelector(s);const targets=[5,7,5];const inputs=targets.map((_,i)=>$('#line'+(i+1)));
const exceptions={quiet:2,quietly:3,every:2,everything:3,ordinary:4,extraordinary:6,fire:1,hour:1,our:1,flowers:2,flower:2,poem:2,poet:2,haiku:2,leaves:1,carries:2,nothing:2,through:1,evening:2,people:2,different:3,world:1,smile:1,smiles:1,loved:1,walked:1,closed:1,tired:1,beautiful:3,little:2,gentle:2,table:2,another:3,alone:2,home:1,something:2,everyone:3,coffee:2};
function syllables(text){return (text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g)||[]).reduce((sum,word)=>{if(exceptions[word]!==undefined)return sum+exceptions[word];let w=word.replace(/'s$/,'');if(w.length<=3)return sum+1;w=w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/,'').replace(/^y/,'');return sum+Math.max(1,(w.match(/[aeiouy]{1,2}/g)||[]).length)},0)}
function validLine(t){return /[a-z]/i.test(t)&&!/[0-9\u0080-\uffff]/.test(t.replace(/[’‘“”–—…]/g,''))}
function update(){
 let valid=true;
 inputs.forEach((input,i)=>{
  const n=syllables(input.value), target=targets[i], counter=$('#count'+(i+1));
  const supported=validLine(input.value), complete=n===target&&supported;
  counter.textContent=(complete?'✓ ':'')+n+' / '+target;
  counter.className='count '+(complete?'valid':n>target?'over':'');
  const delta=target-n;
  const feedback=!input.value.trim()?`Aim for ${target} syllables.`:!supported?'Use English words without numerals for this prototype.':complete?'Target reached (estimated).':delta>0?`${delta} syllable${delta===1?'':'s'} to go.`:`Try ${-delta} fewer syllable${delta===-1?'':'s'}.`;
  $('#feedback'+(i+1)).textContent=feedback;
  counter.title=feedback;
  valid=valid&&complete;
 });
 $('#publish').disabled=!valid||imageBusy||postBusy||!serverReady;
 $('#ready-status').textContent=imageBusy?'Preparing image…':valid?'Balanced. Ready to share.':'Find your 5 · 7 · 5';
 return valid&&!imageBusy&&!postBusy&&serverReady;
}
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function postTime(p){if(!p.createdAt)return p.time||'';const minutes=Math.max(0,Math.floor((Date.now()/1000-p.createdAt)/60));if(minutes<1)return 'Just now';if(minutes<60)return minutes+'m';if(minutes<1440)return Math.floor(minutes/60)+'h';return new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'}).format(new Date(p.createdAt*1000))}
function avatarMarkup(name,url){
 const initials=esc(name.split(' ').map(n=>n[0]).join('').slice(0,2));
 return typeof url==='string'&&/^\/api\/avatars\/[a-z0-9-]+\?v=[a-f0-9]+$/.test(url)?`<img src="${esc(url)}" alt="" loading="lazy" decoding="async">`:initials;
}
function postCard(p){
 const liked=state.liked.includes(p.id), saved=state.saved.includes(p.id);
 return `<article class="post" id="post-${esc(p.id)}"><div class="post-head"><span class="avatar">${avatarMarkup(p.author,p.avatar)}</span><div><span class="post-name">${esc(p.author)}</span><span class="post-handle">${esc(p.handle)}</span></div><span class="post-time">${esc(postTime(p))}</span></div>
 ${p.replyTo?`<button class="text-button reply-label" data-action="thread" data-id="${esc(p.replyTo)}">In response to ${esc(p.reply)} · View original</button>`:''}
 ${(p.mentions||[]).length?`<div class="mention-label">For ${p.mentions.map(h=>esc('@'+h)).join(' · ')}</div>`:''}
 <div class="poem">${p.lines.map(esc).join('<br>')}</div>${renderImage(p.image)}
 <div class="post-footer"><button class="action ${liked?'selected':''}" data-action="like" data-id="${esc(p.id)}" aria-label="${liked?'Unlike':'Like'} haiku by ${esc(p.author)}" aria-pressed="${liked}">${icon('heart')} ${liked?'Liked':'Like'} · ${p.likes}</button><button class="action" data-action="reply" data-id="${esc(p.id)}">${icon('reply')} Reply</button><button class="action thread-link" data-action="thread" data-id="${esc(p.id)}" aria-label="View replies to haiku by ${esc(p.author)}">${p.replyCount||0} ${(p.replyCount||0)===1?'reply':'replies'}</button><button class="action save ${saved?'selected':''}" data-action="save" data-id="${esc(p.id)}" aria-label="Bookmark haiku" aria-pressed="${saved}">${icon('bookmark')}</button></div></article>`;
}
function render(){
 $('#profile-stats').textContent=account?accountPostCount+' posts · '+state.following.length+' following':'';
 let posts=[...(tab==='inbox'&&(view==='home'||view==='explore')?(state.inbox||[]):state.posts)];
 if(view==='bookmarks')posts=posts.filter(p=>state.saved.includes(p.id));
 if(view==='profile')posts=posts.filter(p=>p.userId===account?.id);
 if(tab==='following'&&(view==='home'||view==='explore'))posts=posts.filter(p=>state.following.includes(p.handle));
 const q=$('#search').value.toLowerCase();
 if(view==='explore'&&q)posts=posts.filter(p=>(p.lines.join(' ')+p.author+p.handle+(p.mentions||[]).join(' ')).toLowerCase().includes(q));
 if(threadId)posts=threadPosts;
 $('#thread-heading').hidden=!threadId;
 $('#feed').innerHTML=posts.map(postCard).join('')||`<div class="empty">${tab==='inbox'?'Haikus mentioning you and replies to your posts will appear here.':view==='bookmarks'?'Keep a moment here. Bookmark a haiku to save it.':view==='profile'?'Your first post starts here. Share a thought in three lines.':tab==='following'?'A little quiet here. Find a voice worth following.':'No moments found. Try another word.'}</div>`;
 $('#poet-list').innerHTML=poets.map(p=>`<div class="poet"><span class="avatar">${avatarMarkup(p.author,p.avatar)}</span><div><strong>${esc(p.author)}</strong><small>${esc(p.handle)}</small></div><button class="follow" data-follow="${esc(p.handle)}" aria-pressed="${state.following.includes(p.handle)}">${state.following.includes(p.handle)?'Following':'Follow'}</button></div>`).join('')}

async function openThread(id,scroll=true){
 const request=++threadRequest;
 try{const data=await api('/api/posts/'+encodeURIComponent(id)+'/thread');if(request!==threadRequest)return;threadId=id;threadPosts=data.posts;render();if(scroll)$('#thread-heading').scrollIntoView({block:'start',behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
 catch(error){toast(error.message)}
}
function closeThread(){threadRequest++;threadId=null;threadPosts=[];render()}
$('#close-thread').onclick=closeThread;
function mentionNames(){return $('#mentions').value.split(/[\s,]+/).filter(Boolean).map(h=>h.replace(/^@/,'').toLowerCase())}
$('#mentions').addEventListener('input',async()=>{
 const request=++mentionRequest, q=$('#mentions').value.split(/[\s,]+/).pop().replace(/^@/,'');
 $('#mention-suggestions').innerHTML='';if(!account||!q)return;
 try{const data=await api('/api/people?q='+encodeURIComponent(q));if(request!==mentionRequest)return;$('#mention-suggestions').innerHTML=data.people.map(p=>`<button type="button" class="mention-option" data-mention="${esc(p.username)}"><span class="avatar">${avatarMarkup(p.displayName,p.avatar)}</span> ${esc(p.displayName)} <span>@${esc(p.username)}</span></button>`).join('')}
 catch(error){if(request===mentionRequest)toast(error.message)}
});
$('#mention-suggestions').onclick=e=>{
 const b=e.target.closest('[data-mention]');if(!b)return;
 const parts=$('#mentions').value.split(/[\s,]+/).filter(Boolean);parts.pop();parts.push('@'+b.dataset.mention);
 $('#mentions').value=parts.join(', ')+', ';mentionRequest++;$('#mention-suggestions').innerHTML='';$('#mentions').focus();
};
inputs.forEach(i=>i.addEventListener('input',update));
$('#haiku-form').addEventListener('submit',async e=>{
 e.preventDefault();if(!update())return;if(!ensureAccount())return;
 const responseTo=replyTo;
 const data={mentions:mentionNames(),lines:inputs.map(i=>i.value.trim()),replyTo:replyTo,image:attachment?{...attachment,alt:$('#image-alt').value.trim()}:null};
 postBusy=true;$('#composer-fields').disabled=true;$('#account-button').disabled=true;update();
 try{
  applySnapshot(await api('/api/posts','POST',data));
  inputs.forEach(i=>i.value='');$('#mentions').value='';mentionRequest++;$('#mention-suggestions').innerHTML='';clearAttachment();replyTo=null;$('#reply-context').hidden=true;setView('home');setTab('all');if(responseTo)await openThread(responseTo);toast(responseTo?'Your reply has been shared.':data.mentions.length?'Your haiku has been shared with your mentions.':'Your moment has been shared.');
 }catch(error){$('#image-status').textContent=error.message+' Your draft is still here.';if(error.status===401)openAuth();}
 finally{postBusy=false;$('#composer-fields').disabled=false;$('#account-button').disabled=false;update()}
});
function setView(next){threadRequest++;threadId=null;threadPosts=[];view=next;$('.hero').hidden=view!=='home';$('#profile-summary').hidden=view!=='profile';document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));$('#page-title').textContent={home:'Home',explore:'Explore',bookmarks:'Bookmarks',profile:'Profile'}[view];$('#search-wrap').hidden=view!=='explore';$('.feed-toolbar').hidden=['bookmarks','profile'].includes(view);render()}
function setTab(next){if(next==='inbox'&&!ensureAccount())return;threadRequest++;threadId=null;threadPosts=[];tab=next;document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));render()}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view));document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));$('#search').oninput=render;
function focusComposer(){$('#composer').scrollIntoView({behavior:window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});inputs[0].focus({preventScroll:true})}$('#write').onclick=focusComposer;$('.brand').onclick=e=>{e.preventDefault();setView('home');window.scrollTo({top:0,behavior:window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})};
$('#example').onclick=()=>{['Rain taps on the glass','A warm cup rests in my hands','Clouds drift out of sight'].forEach((v,i)=>inputs[i].value=v);update();inputs[0].focus()};
const prompts=['What did you notice on your way here?','What does a quiet morning sound like?','Find a small detail outside your window.','Describe something you almost walked past.','What stays behind when someone leaves?'];let promptIndex=0;$('#inspire').onclick=()=>{$('#prompt-text').textContent=prompts[++promptIndex%prompts.length];focusComposer()};$('#daily-prompt').onclick=()=>{$('#prompt-text').textContent='After the rain: what remains when the clouds move on?';focusComposer()};
$('#feed').onclick=async e=>{
 const button=e.target.closest('[data-action]');if(!button)return;
 if(button.dataset.action==='thread'){await openThread(button.dataset.id);return;}
 if(!ensureAccount())return;
 const id=button.dataset.id;
 if(button.dataset.action==='reply'){
  const p=[...threadPosts,...state.posts,...(state.inbox||[])].find(p=>p.id===id);if(!p)return;replyTo=p.id;$('#reply-context').hidden=false;
  $('#reply-context').innerHTML=`Replying to ${esc(p.handle)}<blockquote>${p.lines.map(esc).join('<br>')}</blockquote> <button type="button" class="text-button" id="cancel-reply">Cancel</button>`;
  $('#cancel-reply').onclick=()=>{replyTo=null;$('#reply-context').hidden=true};focusComposer();return;
 }
 const key=button.dataset.action==='like'?'liked':'saved';button.disabled=true;
 try{applySnapshot(await api(`/api/posts/${id}/${key==='liked'?'like':'bookmark'}`,'POST',{active:!state[key].includes(id)}));if(threadId)await openThread(threadId,false)}catch(error){toast(error.message)}finally{button.disabled=false}
};
$('#poet-list').onclick=async e=>{
 const b=e.target.closest('[data-follow]');if(!b)return;if(!ensureAccount())return;
 const h=b.dataset.follow;b.disabled=true;
 try{applySnapshot(await api('/api/follows/'+encodeURIComponent(h.slice(1)),'POST',{active:!state.following.includes(h)}))}catch(error){toast(error.message)}finally{b.disabled=false}
};
$('#refresh-feed').onclick=()=>refreshAccount().then(async()=>{if(threadId)await openThread(threadId,false);toast('Feed refreshed.')}).catch(error=>toast(error.message));
render();update();

// Resize before upload; the authenticated API validates and stores the image.
function renderImage(image){
 if(!image||typeof image.src!=='string'||!(/^(?:data:image\/jpeg;base64,[A-Za-z0-9+/=]+|\/api\/images\/[a-z0-9]+)$/.test(image.src)))return '';
 return `<figure class="post-image"><img src="${esc(image.src)}" alt="${esc(image.alt||'Image attached to this haiku; no description provided.')}" loading="lazy" decoding="async" width="${Number(image.width)||1}" height="${Number(image.height)||1}"></figure>`;
}
function clearAttachment(){
 imageRequest++;attachment=null;imageBusy=false;
 $('#image-file').value='';$('#preview-image').removeAttribute('src');
 $('#image-preview').hidden=true;$('#image-alt').value='';
 $('#image-status').textContent='';$('#image-button-label').textContent='Add image';
 update();
}
function fileError(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))return 'Choose a JPG, PNG, or WebP image.';
 if(file.size>10*1024*1024)return 'This image is over 10 MB. Choose a smaller file.';
 if(!file.size)return 'This file is empty. Choose another image.';
 return '';
}
async function prepareImage(file){
 const problem=fileError(file);if(problem)throw new Error(problem);
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('This image could not be opened. Try another JPG, PNG, or WebP.'));image.src=url});
  if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>40000000)throw new Error('Choose an image smaller than 40 megapixels.');
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Image preparation is unavailable in this browser.');
  let edge=1440,src;
  for(let attempt=0;attempt<4;attempt++){
   const scale=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   ctx.fillStyle='#FAF6EC';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   src=canvas.toDataURL('image/jpeg',.78);
   if(src.length<=600000)return {src,width:canvas.width,height:canvas.height};
   edge=Math.round(edge*.75);
  }
  throw new Error('This image is too detailed to attach. Try a smaller image.');
 }finally{URL.revokeObjectURL(url)}
}
$('#add-image').onclick=()=>$('#image-file').click();
$('#remove-image').onclick=()=>{clearAttachment();$('#image-status').textContent='Image removed.';$('#add-image').focus()};
$('#image-file').addEventListener('change',async event=>{
 const file=event.target.files[0];if(!file)return;
 const request=++imageRequest;imageBusy=true;$('#image-status').textContent='Preparing your image…';update();
 try{
  const result=await prepareImage(file);if(request!==imageRequest)return;
  attachment=result;$('#preview-image').src=result.src;$('#image-preview').hidden=false;$('#image-alt').value='';
  $('#image-details').textContent=`${result.width} × ${result.height} · ${Math.ceil(result.src.length*.75/1024)} KB`;
  $('#image-status').textContent='Image ready. Add a description if you can.';
  $('#image-button-label').textContent='Replace image';
 }catch(error){if(request!==imageRequest)return;$('#image-status').textContent=error.message+(attachment?' Your previous image is still attached.':'')}
 finally{if(request===imageRequest){imageBusy=false;event.target.value='';update()}}
});

refreshAccount().catch(error=>{$('#connection-status').textContent='Cannot connect to the account server. Start the PHP server and refresh.';$('#connection-status').hidden=false;toast(error.message)});
