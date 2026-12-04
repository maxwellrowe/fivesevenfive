let account=null,accountPostCount=0,csrfToken='',serverReady=false,authMode='login';
async function api(path,method='GET',data){
 let response;
 try{response=await fetch(path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json',...(method==='GET'?{}:{'X-CSRF-Token':csrfToken})},...(data===undefined?{}:{body:JSON.stringify(data)})})}catch{throw new Error('Could not reach Haiku. Check the local server and try again.')}
 let result;try{result=await response.json()}catch{throw new Error('The account API is unavailable. Open Haiku through the PHP server.')}
 if(!response.ok){const error=new Error(result.error||'The request failed.');error.status=response.status;throw error}return result;
}
function applySnapshot(data){
 if(account?.id!==data.user?.id){threadRequest++;threadId=null;threadPosts=[];mentionRequest++;document.querySelector('#mention-suggestions').innerHTML='';}
 account=data.user;csrfToken=data.csrf;serverReady=true;accountPostCount=data.postCount;
 state={posts:data.posts,inbox:data.inbox||[],liked:data.liked,saved:data.saved,following:data.following.map(h=>'@'+h)};
 poets=data.people.map(p=>({author:p.displayName,handle:'@'+p.username,avatar:p.avatar}));
 document.querySelector('#account-name').textContent=account?.displayName||'Welcome';
 document.querySelector('#account-handle').textContent=account?'@'+account.username:'Sign in to share';
 document.querySelector('#account-button').textContent=account?'Account':'Sign in';
 document.querySelector('#profile-name').textContent=account?.displayName||'Your profile';
 document.querySelector('#profile-handle').textContent=account?'@'+account.username:'Sign in to see your posts.';
 document.querySelector('#profile-bio').textContent=account?.bio||'';
 document.querySelectorAll('.avatar.you').forEach(el=>el.innerHTML=account?avatarMarkup(account.displayName,account.avatar):'?');
 document.querySelector('#remove-avatar').hidden=!account?.avatar;
 document.querySelector('#connection-status').hidden=true;
 render();update();
}
async function refreshAccount(){applySnapshot(await api('/api/bootstrap'))}
function openAuth(mode='login'){
 authMode=mode;const registering=mode==='register';
 document.querySelector('#auth-title').textContent=registering?'Find your voice.':'Welcome back.';
 document.querySelector('#registration-fields').hidden=!registering;
 for(const id of ['#auth-name','#auth-username']){document.querySelector(id).disabled=!registering;document.querySelector(id).required=registering}
 document.querySelector('#auth-password').autocomplete=registering?'new-password':'current-password';
 document.querySelector('#auth-password').minLength=registering?12:1;
 document.querySelector('#signin-tab').setAttribute('aria-pressed',String(!registering));
 document.querySelector('#signup-tab').setAttribute('aria-pressed',String(registering));
 document.querySelector('#auth-submit').textContent=registering?'Create account':'Sign in';
 document.querySelector('#auth-error').textContent='';
 const dialog=document.querySelector('#auth-dialog');if(!dialog.open)dialog.showModal();
}
function ensureAccount(){if(account)return true;openAuth();return false}
function openSettings(){
 if(!ensureAccount())return;
 document.querySelector('#settings-email').textContent='@'+account.username+' · '+account.email;
 document.querySelector('#settings-name').value=account.displayName;
 document.querySelector('#settings-bio').value=account.bio;
 document.querySelector('#profile-message').textContent='';document.querySelector('#password-message').textContent='';document.querySelector('#avatar-message').textContent='';
 document.querySelector('#password-form').reset();document.querySelector('#settings-dialog').showModal();
}
document.querySelector('#account-button').onclick=()=>account?openSettings():openAuth();
document.querySelector('#edit-profile').onclick=openSettings;
document.querySelector('#signin-tab').onclick=()=>openAuth('login');
document.querySelector('#signup-tab').onclick=()=>openAuth('register');
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>document.querySelector('#'+b.dataset.close).close());
document.querySelector('#auth-form').onsubmit=async event=>{
 event.preventDefault();const fields=document.querySelector('#auth-fields');fields.disabled=true;
 document.querySelector('#auth-error').textContent='';
 const data={email:document.querySelector('#auth-email').value,password:document.querySelector('#auth-password').value};
 if(authMode==='register'){data.displayName=document.querySelector('#auth-name').value;data.username=document.querySelector('#auth-username').value}
 try{if(!csrfToken)await refreshAccount();applySnapshot(await api('/api/'+authMode,'POST',data));document.querySelector('#auth-dialog').close();document.querySelector('#auth-form').reset();toast('Welcome, '+account.displayName+'.')}
 catch(error){document.querySelector('#auth-error').textContent=error.message}
 finally{fields.disabled=false}
};
document.querySelector('#profile-form').onsubmit=async event=>{
 event.preventDefault();const fields=document.querySelector('#profile-fields');fields.disabled=true;
 try{applySnapshot(await api('/api/profile','PATCH',{displayName:document.querySelector('#settings-name').value,bio:document.querySelector('#settings-bio').value}));document.querySelector('#profile-message').textContent='Profile saved.'}
 catch(error){document.querySelector('#profile-message').textContent=error.message}finally{fields.disabled=false}
};
document.querySelector('#password-form').onsubmit=async event=>{
 event.preventDefault();const fields=document.querySelector('#password-fields');fields.disabled=true;
 try{applySnapshot(await api('/api/password','POST',{currentPassword:document.querySelector('#current-password').value,newPassword:document.querySelector('#new-password').value}));document.querySelector('#password-form').reset();document.querySelector('#password-message').textContent='Password updated. Other sessions have been signed out.'}
 catch(error){document.querySelector('#password-message').textContent=error.message}finally{fields.disabled=false}
};
document.querySelector('#signout').onclick=async ()=>{
 const button=document.querySelector('#signout');button.disabled=true;
 try{applySnapshot(await api('/api/logout','POST',{}));document.querySelector('#settings-dialog').close();replyTo=null;document.querySelector('#reply-context').hidden=true;setView('home');toast('Signed out.')}
 catch(error){document.querySelector('#profile-message').textContent=error.message}finally{button.disabled=false}
};

let avatarBusy=false;
function setAvatarBusy(busy){
 avatarBusy=busy;
 for(const id of ['#upload-avatar','#remove-avatar','#signout'])document.querySelector(id).disabled=busy;
}
document.querySelector('#upload-avatar').onclick=()=>document.querySelector('#avatar-file').click();
document.querySelector('#avatar-file').addEventListener('change',async event=>{
 const file=event.target.files[0];if(!file||avatarBusy)return;
 const owner=account?.id;setAvatarBusy(true);document.querySelector('#avatar-message').textContent='Preparing photo…';
 try{
  const image=await prepareImage(file);if(account?.id!==owner)throw new Error('Your account changed. Choose your photo again.');
  applySnapshot(await api('/api/profile/photo','POST',{src:image.src}));
  document.querySelector('#avatar-message').textContent='Profile photo saved.';
 }catch(error){document.querySelector('#avatar-message').textContent=error.message}
 finally{setAvatarBusy(false);event.target.value=''}
});
document.querySelector('#remove-avatar').onclick=async()=>{
 if(avatarBusy)return;setAvatarBusy(true);
 try{applySnapshot(await api('/api/profile/photo','DELETE'));document.querySelector('#avatar-message').textContent='Profile photo removed.'}
 catch(error){document.querySelector('#avatar-message').textContent=error.message}
 finally{setAvatarBusy(false)}
};
