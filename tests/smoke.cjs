const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const nodes=new Map();
function element(key){if(!nodes.has(key))nodes.set(key,{value:'',dataset:{},classList:{add(){},remove(){},toggle(){}},addEventListener(event,fn){this[event]=fn},focus(){},scrollIntoView(){},removeAttribute(key){delete this[key]},setAttribute(key,value){this[key]=value},showModal(){this.open=true},close(){this.open=false},reset(){}});return nodes.get(key)}
let snapshot={user:null,csrf:'test-csrf',postCount:0,posts:[{id:'s1',userId:'demo',author:'Aiko',handle:'@aiko',lines:['Old leaves touch the ground','The wind carries them back home','Roots wait in the dark'],likes:0,time:'1h',tag:''}],liked:[],saved:[],following:[],people:[{id:'demo',displayName:'Aiko',username:'aiko',bio:''}]};
const calls=[];let failure=null;
const ctx=vm.createContext({document:{querySelector:element,querySelectorAll:()=>[]},fetch:async(path,options)=>{
 calls.push({path,options});if(failure)return {ok:false,status:failure.status,json:async()=>({error:failure.message})};
 if(path==='/api/login'){snapshot.user={id:'me',displayName:'Reader',username:'reader',email:'reader@example.test',bio:''}}
 if(path==='/api/logout'){snapshot.user=null}
 if(path==='/api/people?q=ai')return {ok:true,json:async()=>({people:[{displayName:'Aiko',username:'aiko'}]})};
 if(path.endsWith('/thread'))return {ok:true,json:async()=>({posts:snapshot.posts})};
 if(path==='/api/posts'){
  const data=JSON.parse(options.body);snapshot.posts.unshift({id:'new',userId:'me',author:'Reader',handle:'@reader',lines:data.lines,likes:0,time:'Now',tag:'',image:data.image,reply:data.replyTo?'@aiko':null,replyTo:data.replyTo,mentions:data.mentions||[]});snapshot.postCount++;
 }
 return {ok:true,json:async()=>JSON.parse(JSON.stringify(snapshot))};
},window:{scrollTo(){}},setTimeout:()=>1,clearTimeout(){}});
const run=code=>vm.runInContext(code,ctx);
(async()=>{
run(readFileSync('accounts.js','utf8'));run(readFileSync('app.js','utf8'));
await new Promise(resolve=>setImmediate(resolve));
assert.equal(run('serverReady'),true);
assert.equal(run('update()'),false);
run("$('#example').onclick()");assert.equal(run('update()'),true);
assert.deepEqual(Array.from(run('inputs.map(i=>syllables(i.value))')),[5,7,5]);
await run("$('#haiku-form').submit({preventDefault(){}})");
assert.equal(element('#auth-dialog').open,true);
assert.equal(calls.filter(c=>c.path==='/api/posts').length,0);
run("$('#auth-email').value='reader@example.test';$('#auth-password').value='a-long-password'");
await run("$('#auth-form').onsubmit({preventDefault(){}})");
assert.equal(run('account.username'),'reader');assert.equal(element('#account-button').textContent,'Account');
run("attachment={src:'data:image/jpeg;base64,YWJj',width:800,height:600};$('#image-alt').value='A quiet garden';imageBusy=true");assert.equal(run('update()'),false);
run('imageBusy=false');
await run("$('#haiku-form').submit({preventDefault(){}})");
assert.equal(run('state.posts[0].image.alt'),'A quiet garden');assert.equal(run('attachment'),null);
assert.match(element('#feed').innerHTML,/A quiet garden/);
assert.equal(calls.find(c=>c.path==='/api/posts').options.headers['X-CSRF-Token'],'test-csrf');
run("setView('profile')");assert.match(element('#feed').innerHTML,/Rain taps/);assert.doesNotMatch(element('#feed').innerHTML,/Old leaves/);
run("state.saved=['s1'];setView('bookmarks')");assert.match(element('#feed').innerHTML,/Old leaves/);assert.doesNotMatch(element('#feed').innerHTML,/Rain taps/);
run("setView('explore');$('#search').value='rain';render()");assert.match(element('#feed').innerHTML,/Rain taps/);
assert.equal(run("renderImage({src:'javascript:alert(1)'})"),'');
assert.equal(run("avatarMarkup('Aiko Tanaka','javascript:alert(1)')"),'AT');
assert.match(run("avatarMarkup('Aiko','/api/avatars/abc123?v=abcd')"),/<img/);
assert.doesNotMatch(run("avatarMarkup('Aiko','https://outside.example/photo')"),/<img/);
assert.match(run("renderImage({src:'/api/images/abc123',alt:'Image',width:2,height:2})"),/api\/images/);
assert.match(run("fileError({type:'image/svg+xml',size:1})"),/JPG/);
run("setView('home');$('#mentions').value='@ai'");
await run("$('#mentions').input()");assert.match(element('#mention-suggestions').innerHTML,/@aiko/);
run("$('#mention-suggestions').onclick({target:{closest:()=>({dataset:{mention:'aiko'}})}})");assert.equal(element('#mentions').value,'@aiko, ');
await run("$('#feed').onclick({target:{closest:()=>({dataset:{action:'reply',id:'s1'}})}})");
assert.equal(run('replyTo'),'s1');assert.match(element('#reply-context').innerHTML,/Old leaves/);
run("$('#example').onclick()");await run("$('#haiku-form').submit({preventDefault(){}})");
assert.equal(run('threadId'),'s1');assert.equal(run('replyTo'),null);assert.match(element('#feed').innerHTML,/For @aiko/);
const sent=calls.filter(c=>c.path==='/api/posts').pop();assert.deepEqual(JSON.parse(sent.options.body).mentions,['aiko']);assert.equal(JSON.parse(sent.options.body).replyTo,'s1');
run("$('#close-thread').onclick();state.inbox=[state.posts[0]];setTab('inbox')");assert.match(element('#feed').innerHTML,/For @aiko/);assert.doesNotMatch(element('#feed').innerHTML,/Old leaves/);
assert.match(run("postCard({...state.posts[0],mentions:['<img onerror=bad>']})"),/&lt;img/);
failure={status:500,message:'Server unavailable'};
run("$('#example').onclick();attachment={src:'data:image/jpeg;base64,YWJj',width:800,height:600}");
await run("$('#haiku-form').submit({preventDefault(){}})");
assert.equal(run('inputs[0].value'),'Rain taps on the glass');assert.equal(run('attachment.width'),800);assert.match(element('#image-status').textContent,/draft is still here/);assert.equal(element('#composer-fields').disabled,false);
failure=null;
await run("$('#signout').onclick()");assert.equal(run('account'),null);assert.equal(element('#account-button').textContent,'Sign in');
console.log('PASS: mention suggestions and submission, reply composer and conversation, inbox filtering, avatar URL validation, API bootstrap, guest sign-in gate, account UI, CSRF transport, syllable gate, image post submission, profile filtering, bookmarks/search, image URL safety, failed-request draft recovery, logout.');
})().catch(error=>{console.error(error);process.exitCode=1});
