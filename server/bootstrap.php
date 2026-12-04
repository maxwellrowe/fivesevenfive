<?php
declare(strict_types=1);
ini_set('display_errors', '0');
// Only enable behind Railway's HTTP edge; private services share this trust boundary.
if(getenv('HAIKU_TRUST_RAILWAY_PROXY')==='1' && filter_var($_SERVER['HTTP_X_REAL_IP']??'',FILTER_VALIDATE_IP)){
 $_SERVER['REMOTE_ADDR']=$_SERVER['HTTP_X_REAL_IP'];
}
function respond(array $data, int $status=200): void {
 http_response_code($status);header('Content-Type: application/json; charset=utf-8');
 header('Cache-Control: no-store');echo json_encode($data, JSON_UNESCAPED_SLASHES);exit;
}
function fail(string $message, int $status=400): void {respond(['error'=>$message],$status);}
function db(): PDO {
 static $db;
 if($db)return $db;
 $dir=getenv('HAIKU_DATA_DIR') ?: dirname(__DIR__).'/.data';
 if(!is_dir($dir)&&!mkdir($dir,0700,true))throw new RuntimeException('Cannot create data directory');
 $db=new PDO('sqlite:'.$dir.'/haiku.sqlite',null,null,[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC]);
 $db->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
 $db->exec(file_get_contents(__DIR__.'/schema.sql'));
 $db->beginTransaction();
 try {
  $people=[['demo-aiko','aiko','Aiko Tanaka'],['demo-ren','renmori','Ren Mori'],['demo-sora','sorasky','Sora Kim']];
  foreach($people as $p){$q=$db->prepare('INSERT OR IGNORE INTO users(id,username,display_name,created_at) VALUES(?,?,?,?)');$q->execute([...$p,time()-86400]);}
  $poems=[['s1','demo-aiko',['Old leaves touch the ground','The wind carries them back home','Roots wait in the dark']],['s2','demo-ren',['Rain taps on the glass','A warm cup rests in my hands','Clouds drift out of sight']],['s3','demo-sora',['The last train is gone','Street lights hum a quiet song','I walk home alone']],['s4','demo-aiko',['Soft light on the floor','My cat sleeps through all the noise','Nothing more to do']]];
  foreach($poems as $i=>$p){$q=$db->prepare('INSERT OR IGNORE INTO posts(id,user_id,lines,created_at) VALUES(?,?,?,?)');$q->execute([$p[0],$p[1],json_encode($p[2]),time()-($i+1)*3600]);}
  $db->commit();
 }catch(Throwable $e){$db->rollBack();throw $e;}
 return $db;
}
function query(string $sql,array $params=[]): PDOStatement {$q=db()->prepare($sql);$q->execute($params);return $q;}
function beginSession(): void {
 $dir=getenv('HAIKU_DATA_DIR') ?: dirname(__DIR__).'/.data';
 db();if(!is_dir($dir.'/sessions'))mkdir($dir.'/sessions',0700,true);
 session_save_path($dir.'/sessions');ini_set('session.use_strict_mode','1');ini_set('session.use_only_cookies','1');ini_set('session.gc_maxlifetime','86400');
 session_name('haiku_session');
 session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>getenv('HAIKU_SECURE_COOKIES')==='1'||(!empty($_SERVER['HTTPS'])&&$_SERVER['HTTPS']!=='off'),'httponly'=>true,'samesite'=>'Lax']);
 session_start();
 if(isset($_SESSION['user_id'])&&(time()-($_SESSION['last_seen']??0)>7200||time()-($_SESSION['signed_in']??0)>86400)){
  $_SESSION=[];session_regenerate_id(true);
 }
 $_SESSION['csrf']=$_SESSION['csrf']??bin2hex(random_bytes(32));$_SESSION['last_seen']=time();
}
function currentUser(): ?array {
 if(!isset($_SESSION['user_id']))return null;
 $u=query('SELECT * FROM users WHERE id=?',[$_SESSION['user_id']])->fetch();
 if(!$u||(int)$u['auth_version']!==($_SESSION['auth_version']??null)){unset($_SESSION['user_id']);return null;}
 return $u;
}
function requireUser(): array {$u=currentUser();if(!$u)fail('Sign in to continue.',401);return $u;}
function publicUser(array $u,bool $private=false): array {
 $photo=query('SELECT version FROM profile_photos WHERE user_id=?',[$u['id']])->fetchColumn();
 $result=['avatar'=>$photo?'/api/avatars/'.$u['id'].'?v='.$photo:null,'id'=>$u['id'],'username'=>$u['username'],'displayName'=>$u['display_name'],'bio'=>$u['bio']];
 if($private)$result['email']=$u['email'];return $result;
}
function signIn(array $u): void {
 session_regenerate_id(true);$_SESSION=['user_id'=>$u['id'],'auth_version'=>(int)$u['auth_version'],'signed_in'=>time(),'last_seen'=>time(),'csrf'=>bin2hex(random_bytes(32))];
}
function body(): array {
 if(stripos($_SERVER['CONTENT_TYPE']??'','application/json')!==0)fail('Send JSON content.',415);
 if((int)($_SERVER['CONTENT_LENGTH']??0)>750000)fail('This request is too large.',413);
 $raw=file_get_contents('php://input',false,null,0,750001);if(strlen($raw)>750000)fail('This request is too large.',413);
 try{$data=json_decode($raw,true,512,JSON_THROW_ON_ERROR);}catch(Throwable $e){fail('Invalid JSON.');}
 if(!is_array($data))fail('Invalid request.');return $data;
}
function csrf(): void {
 $origin=$_SERVER['HTTP_ORIGIN']??'';$allowed=getenv('HAIKU_ORIGIN') ?: 'http://'.($_SERVER['HTTP_HOST']??'');
 if($origin&&$origin!==$allowed)fail('Request origin not allowed.',403);
 if(!hash_equals($_SESSION['csrf'],$_SERVER['HTTP_X_CSRF_TOKEN']??''))fail('Your session changed. Refresh and try again.',403);
}
function rateLimit(string $key,int $max,int $seconds): void {
 $now=time();$bucket=hash('sha256',$key);
 query('DELETE FROM rate_limits WHERE expires<?',[$now]);
 query('INSERT INTO rate_limits(bucket,attempts,expires) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1',[$bucket,$now+$seconds]);
 $row=query('SELECT attempts,expires FROM rate_limits WHERE bucket=?',[$bucket])->fetch();
 if((int)$row['attempts']>$max){header('Retry-After: '.max(1,$row['expires']-$now));fail('Too many attempts. Please try again later.',429);}
}
function textField(array $data,string $key,int $min,int $max): string {
 if(!isset($data[$key])||!is_string($data[$key]))fail('Please provide '.$key.'.');
 $value=trim($data[$key]);if(mb_strlen($value)<$min||mb_strlen($value)>$max||preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F]/',$value))fail('Please check '.$key.'.');return $value;
}
function passwordField(array $data,string $key='password'): string {
 $value=$data[$key]??null;if(!is_string($value)||strlen($value)<12||strlen($value)>72||str_contains($value,"\0"))fail('Use a password between 12 and 72 bytes.');return $value;
}
