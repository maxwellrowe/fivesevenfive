"""End-to-end account API tests against an isolated, disposable SQLite database."""
import base64, http.cookiejar, json, os, pathlib, socket, sqlite3, subprocess, tempfile, time, urllib.request, urllib.error
ROOT=pathlib.Path(__file__).resolve().parents[1]
class Client:
    def __init__(self,base):
        self.base=base; self.jar=http.cookiejar.CookieJar(); self.http=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar)); self.csrf=''
    def call(self,path,method='GET',data=None,status=200,token=None,origin=None):
        headers={'Content-Type':'application/json'}
        if method!='GET': headers['X-CSRF-Token']=self.csrf if token is None else token
        if origin:headers['Origin']=origin
        request=urllib.request.Request(self.base+path,data=None if data is None else json.dumps(data).encode(),headers=headers,method=method)
        try: response=self.http.open(request)
        except urllib.error.HTTPError as error:response=error
        raw=response.read(); assert response.code==status,(path,response.code,status,raw[:160])
        try:result=json.loads(raw)
        except (ValueError,UnicodeDecodeError):result=raw
        if isinstance(result,dict) and 'csrf' in result:self.csrf=result['csrf']
        return result,response.headers
with tempfile.TemporaryDirectory(prefix='haiku-account-test-') as temp:
    with socket.socket() as sock:sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
    base=f'http://127.0.0.1:{port}'
    with open(pathlib.Path(temp)/'server.log','w+') as log:
        server=subprocess.Popen(['php','-S',f'127.0.0.1:{port}','router.php'],cwd=ROOT,env={**os.environ,'HAIKU_DATA_DIR':temp},stdout=log,stderr=log)
        try:
            anonymous=Client(base)
            for _ in range(50):
                try:guest,headers=anonymous.call('/api/bootstrap');break
                except urllib.error.URLError:time.sleep(.1)
            else:raise AssertionError('Server did not start')
            assert guest['user'] is None and len(guest['posts'])==4
            health,_=anonymous.call('/healthz');assert health=={'status':'ok'}
            assert 'HttpOnly' in headers.get('Set-Cookie','') and 'SameSite=Lax' in headers.get('Set-Cookie','')
            assert all('email' not in person for person in guest['people'])
            anonymous.call('/api/posts','POST',{},status=401)
            anonymous.call('/api/register','POST',{},status=403,token='bad')
            anonymous.call('/api/register','POST',{},status=403,origin='https://elsewhere.example')
            alice=Client(base);alice.call('/api/bootstrap')
            old_cookie=next(iter(alice.jar)).value
            payload={'email':'alice@example.test','username':'alice','displayName':'Alice','password':'long-test-password-123'}
            first,_=alice.call('/api/register','POST',payload,status=201)
            aid=first['user']['id'];assert next(iter(alice.jar)).value!=old_cookie
            assert first['user']['email']==payload['email']
            assert 'password_hash' not in json.dumps(first)
            bob=Client(base);bob.call('/api/bootstrap')
            bob.call('/api/register','POST',payload,status=409)
            second,_=bob.call('/api/register','POST',dict(payload,email='bob@example.test',username='bob',displayName='Bob'),status=201)
            bid=second['user']['id'];assert aid!=bid
            valid=['Rain taps on the glass','A warm cup rests in my hands','Clouds drift out of sight']
            alice.call('/api/posts','POST',{'lines':['a','b','c']},status=422)
            jpeg=subprocess.check_output(['php','-r','$i=imagecreatetruecolor(2,2);ob_start();imagejpeg($i);echo base64_encode(ob_get_clean());'],cwd=ROOT).decode()
            image={'src':'data:image/jpeg;base64,'+jpeg,'alt':'A test image'}
            posted,_=alice.call('/api/posts','POST',{'lines':valid,'userId':bid,'image':image},status=201)
            post=next(p for p in posted['posts'] if p['userId']==aid);pid=post['id']
            assert post['author']=='Alice' and post['image']['alt']=='A test image'
            raw,headers=anonymous.call(post['image']['src']);assert raw[:2]==b'\xff\xd8' and headers['Content-Type']=='image/jpeg'
            alice.call('/api/posts','POST',{'lines':valid,'image':{'src':'data:image/jpeg;base64,YWJj'}},status=422)
            bob.call('/api/posts','POST',{'lines':valid,'replyTo':pid},status=201)
            liked,_=bob.call('/api/posts/'+pid+'/like','POST',{'active':True})
            assert pid in liked['liked'] and next(p for p in liked['posts'] if p['id']==pid)['likes']==1
            bob.call('/api/posts/'+pid+'/like','POST',{'active':True})
            bookmarks,_=bob.call('/api/posts/'+pid+'/bookmark','POST',{'active':True});assert pid in bookmarks['saved']
            aview,_=alice.call('/api/bootstrap');assert pid not in aview['saved'] and pid not in aview['liked']
            follows,_=bob.call('/api/follows/alice','POST',{'active':True});assert 'alice' in follows['following']
            bob.call('/api/follows/bob','POST',{'active':True},status=400)
            bob.call('/api/profile','PATCH',{'displayName':'New Bob','bio':'A short bio','id':aid})
            aview,_=alice.call('/api/bootstrap');assert aview['user']['displayName']=='Alice'
            persisted,_=bob.call('/api/bootstrap');assert persisted['user']['displayName']=='New Bob'
            alice2=Client(base);alice2.call('/api/bootstrap')
            alice2.call('/api/login','POST',{'email':payload['email'],'password':'wrong'},status=401)
            alice2.call('/api/login','POST',{'email':payload['email'],'password':payload['password']})
            alice.call('/api/password','POST',{'currentPassword':'wrong','newPassword':'a-new-password-123'},status=401)
            alice.call('/api/password','POST',{'currentPassword':payload['password'],'newPassword':'a-new-password-123'})
            revoked,_=alice2.call('/api/bootstrap');assert revoked['user'] is None
            alice2.call('/api/posts','POST',{'lines':valid},status=401)
            alice.call('/api/logout','POST',{})
            after,_=alice.call('/api/bootstrap');assert after['user'] is None
            alice.call('/api/login','POST',{'email':payload['email'],'password':payload['password']},status=401)
            alice.call('/api/login','POST',{'email':payload['email'],'password':'a-new-password-123'})
            # Idle timeout is enforced independently of PHP garbage collection.
            session=pathlib.Path(temp)/'sessions'/('sess_'+next(iter(alice.jar)).value)
            import re
            session.write_text(re.sub(r'last_seen\|i:\d+;',f'last_seen|i:{int(time.time())-7201};',session.read_text()))
            expired,_=alice.call('/api/bootstrap');assert expired['user'] is None
            for n in range(11):anonymous.call('/api/login','POST',{'email':'unknown@example.test','password':'wrong'},status=401 if n<10 else 429)
            for path in ['/server/bootstrap.php','/server/schema.sql','/tests/accounts.py','/.env','/router.php','/.data/haiku.sqlite','/.data/sessions/anything','/Dockerfile','/deploy/start.sh','/railway.json']:
                anonymous.call(path,status=404)
            with sqlite3.connect(pathlib.Path(temp)/'haiku.sqlite') as db:
                password=db.execute('SELECT password_hash FROM users WHERE id=?',(aid,)).fetchone()[0]
                assert password.startswith('$2') and password!='a-new-password-123'
            print('PASS: registration, session rotation, hashing, login/logout, profile ownership, password revocation, idle expiry, CSRF/origin checks, rate limits, private routes, server syllable/image validation, account isolation, image persistence, likes, bookmarks, follows, replies.')
        finally:
            server.terminate();server.wait(timeout=5)
