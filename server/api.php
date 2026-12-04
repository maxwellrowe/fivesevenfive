<?php
declare(strict_types=1);
require __DIR__.'/bootstrap.php';require __DIR__.'/syllables.php';
beginSession();$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);$method=$_SERVER['REQUEST_METHOD'];
if(!in_array($method,['GET','POST','PATCH','DELETE'],true))fail('Method not allowed.',405);
if($method!=='GET')csrf();
function readPosts(string $where='1=1',array $params=[]): array {
 $rows=query('SELECT p.id,p.user_id,p.reply_to,p.lines,p.created_at,p.image_width,p.image_height,p.image_alt,p.image IS NOT NULL AS has_image,u.display_name,u.username,photo.version AS avatar_version,ru.username AS reply_name,(SELECT count(*) FROM posts WHERE reply_to=p.id) AS replies,(SELECT count(*) FROM likes WHERE post_id=p.id) AS likes FROM posts p JOIN users u ON u.id=p.user_id LEFT JOIN profile_photos photo ON photo.user_id=u.id LEFT JOIN posts rp ON rp.id=p.reply_to LEFT JOIN users ru ON ru.id=rp.user_id WHERE '.$where.' ORDER BY p.created_at DESC,p.id DESC LIMIT 200',$params)->fetchAll();
 return array_map(function($r){return ['id'=>$r['id'],'userId'=>$r['user_id'],'avatar'=>$r['avatar_version']?'/api/avatars/'.$r['user_id'].'?v='.$r['avatar_version']:null,'author'=>$r['display_name'],'handle'=>'@'.$r['username'],'lines'=>json_decode($r['lines'],true),'likes'=>(int)$r['likes'],'createdAt'=>(int)$r['created_at'],'time'=>gmdate('Y-m-d H:i',(int)$r['created_at']).' UTC','tag'=>'','replyTo'=>$r['reply_to'],'replyCount'=>(int)$r['replies'],'mentions'=>query('SELECT u.username FROM post_mentions m JOIN users u ON u.id=m.user_id WHERE m.post_id=? ORDER BY u.username',[$r['id']])->fetchAll(PDO::FETCH_COLUMN),'reply'=>$r['reply_name']?'@'.$r['reply_name']:null,'image'=>$r['has_image']?['src'=>'/api/images/'.$r['id'],'width'=>(int)$r['image_width'],'height'=>(int)$r['image_height'],'alt'=>$r['image_alt']]:null];},$rows);
}
function snapshot(): array {
 $user=currentUser();$uid=$user['id']??'';
 $posts=readPosts();
 $inbox=$user?readPosts('EXISTS (SELECT 1 FROM post_mentions m WHERE m.post_id=p.id AND m.user_id=?) OR rp.user_id=?',[$uid,$uid]):[];
 $people=query('SELECT id,username,display_name,bio FROM users WHERE id!=? ORDER BY created_at DESC,id LIMIT 12',[$uid])->fetchAll();
 return ['user'=>$user?publicUser($user,true):null,'csrf'=>$_SESSION['csrf'],'posts'=>$posts,'inbox'=>$inbox,
 'liked'=>query('SELECT post_id FROM likes WHERE user_id=?',[$uid])->fetchAll(PDO::FETCH_COLUMN),
 'saved'=>query('SELECT post_id FROM bookmarks WHERE user_id=?',[$uid])->fetchAll(PDO::FETCH_COLUMN),
 'following'=>query('SELECT u.username FROM follows f JOIN users u ON u.id=f.followed_id WHERE f.user_id=?',[$uid])->fetchAll(PDO::FETCH_COLUMN),
 'people'=>array_map(fn($p)=>publicUser($p),$people),
 'postCount'=>(int)query('SELECT count(*) FROM posts WHERE user_id=?',[$uid])->fetchColumn()];
}
if($path==='/api/bootstrap'&&$method==='GET')respond(snapshot());
if($path==='/api/people'&&$method==='GET'){
 requireUser();$q=$_GET['q']??'';
 if(!is_string($q)||!preg_match('/^[a-z0-9_]{1,24}$/i',$q))respond(['people'=>[]]);
 $people=query("SELECT id,username,display_name,bio FROM users WHERE password_hash IS NOT NULL AND substr(username,1,?)=? COLLATE NOCASE ORDER BY username LIMIT 8",[strlen($q),$q])->fetchAll();
 respond(['people'=>array_map(fn($p)=>publicUser($p),$people)]);
}
if(preg_match('~^/api/posts/([a-z0-9]+)/thread$~',$path,$m)&&$method==='GET'){
 $parent=readPosts('p.id=?',[$m[1]]);if(!$parent)fail('Post not found.',404);
 respond(['posts'=>array_merge($parent,array_reverse(readPosts('p.reply_to=?',[$m[1]])))]);
}

if($path==='/api/register'&&$method==='POST'){
 rateLimit('register:'.($_SERVER['REMOTE_ADDR']??''),10,3600);$data=body();
 $email=strtolower(textField($data,'email',3,254));if(!filter_var($email,FILTER_VALIDATE_EMAIL))fail('Enter a valid email address.');
 $username=strtolower(textField($data,'username',3,24));if(!preg_match('/^[a-z0-9_]{3,24}$/',$username))fail('Use 3–24 letters, numbers, or underscores for your username.');
 $name=textField($data,'displayName',1,60);$password=passwordField($data);
 if(query('SELECT id FROM users WHERE email=? OR username=?',[$email,$username])->fetch())fail('That email or username is unavailable.',409);
 $id=bin2hex(random_bytes(16));$hash=password_hash($password,PASSWORD_DEFAULT);
 try{query('INSERT INTO users(id,email,username,display_name,password_hash,created_at) VALUES(?,?,?,?,?,?)',[$id,$email,$username,$name,$hash,time()]);}catch(PDOException $e){if($e->getCode()==='23000')fail('That email or username is unavailable.',409);throw $e;}
 signIn(query('SELECT * FROM users WHERE id=?',[$id])->fetch());respond(snapshot(),201);
}
if($path==='/api/login'&&$method==='POST'){
 $data=body();$email=strtolower(textField($data,'email',3,254));
 rateLimit('login-ip:'.($_SERVER['REMOTE_ADDR']??''),40,900);rateLimit('login-email:'.$email,10,900);
 $password=$data['password']??'';if(!is_string($password)||strlen($password)>72||str_contains($password,"\0"))fail('Email or password is incorrect.',401);
 $u=query('SELECT * FROM users WHERE email=?',[$email])->fetch();
 $hash=$u['password_hash']??'$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.';
 $valid=password_verify($password,$hash);if(!$u||!$u['password_hash']||!$valid)fail('Email or password is incorrect.',401);
 if(password_needs_rehash($u['password_hash'],PASSWORD_DEFAULT))query('UPDATE users SET password_hash=? WHERE id=?',[password_hash($password,PASSWORD_DEFAULT),$u['id']]);
 signIn($u);respond(snapshot());
}
if($path==='/api/logout'&&$method==='POST'){
 $_SESSION=[];session_regenerate_id(true);$_SESSION['csrf']=bin2hex(random_bytes(32));respond(snapshot());
}
if($path==='/api/profile'&&$method==='PATCH'){
 $u=requireUser();$data=body();$name=textField($data,'displayName',1,60);$bio=textField($data,'bio',0,160);
 query('UPDATE users SET display_name=?,bio=? WHERE id=?',[$name,$bio,$u['id']]);respond(snapshot());
}
if($path==='/api/profile/photo'&&$method==='POST'){
 $u=requireUser();rateLimit('avatar:'.$u['id'],20,3600);$data=body();$src=$data['src']??null;
 if(!is_string($src)||strlen($src)>600000||!preg_match('/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/',$src,$m))fail('Choose a supported profile photo.',422);
 $bytes=base64_decode($m[1],true);$size=$bytes?@getimagesizefromstring($bytes):false;
 if(!$size||$size[2]!==IMAGETYPE_JPEG||$size[0]>1440||$size[1]>1440)fail('Choose a photo no larger than 1440 pixels per side.',422);
 $source=@imagecreatefromstring($bytes);if(!$source)fail('This photo could not be read.',422);
 $edge=min($size[0],$size[1]);$photo=imagecreatetruecolor(256,256);
 imagecopyresampled($photo,$source,0,0,(int)(($size[0]-$edge)/2),(int)(($size[1]-$edge)/2),256,256,$edge,$edge);
 ob_start();imagejpeg($photo,null,85);$bytes=ob_get_clean();imagedestroy($source);imagedestroy($photo);
 query('INSERT INTO profile_photos(user_id,image,version) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET image=excluded.image,version=excluded.version',[$u['id'],$bytes,bin2hex(random_bytes(8))]);
 respond(snapshot());
}
if($path==='/api/profile/photo'&&$method==='DELETE'){
 $u=requireUser();query('DELETE FROM profile_photos WHERE user_id=?',[$u['id']]);respond(snapshot());
}
if(preg_match('~^/api/avatars/([a-z0-9-]+)$~',$path,$m)&&$method==='GET'){
 $row=query('SELECT image FROM profile_photos WHERE user_id=?',[$m[1]])->fetch();if(!$row)fail('Photo not found.',404);
 session_write_close();header('Content-Type: image/jpeg');header('Cache-Control: public, max-age=300');header('Content-Length: '.strlen($row['image']));echo $row['image'];exit;
}
if($path==='/api/password'&&$method==='POST'){
 $u=requireUser();rateLimit('password:'.$u['id'],10,900);$data=body();$old=$data['currentPassword']??'';
 if(!is_string($old)||strlen($old)>72||str_contains($old,"\0")||!password_verify($old,$u['password_hash']))fail('Current password is incorrect.',401);
 $new=passwordField($data,'newPassword');query('UPDATE users SET password_hash=?,auth_version=auth_version+1 WHERE id=?',[password_hash($new,PASSWORD_DEFAULT),$u['id']]);signIn(query('SELECT * FROM users WHERE id=?',[$u['id']])->fetch());respond(snapshot());
}
if($path==='/api/posts'&&$method==='POST'){
 $u=requireUser();rateLimit('posts:'.$u['id'],30,3600);$data=body();$lines=validateLines($data['lines']??null);
 $reply=$data['replyTo']??null;if($reply!==null&&(!is_string($reply)||!query('SELECT id FROM posts WHERE id=?',[$reply])->fetch()))fail('The original post is unavailable.',404);
 $mentions=$data['mentions']??[];
 if(!is_array($mentions)||count($mentions)>5)fail('Mention up to five people.',422);
 $recipients=[];
 foreach($mentions as $name){
  if(!is_string($name)||!preg_match('/^@?[a-z0-9_]{3,24}$/i',$name))fail('Use a valid @username.',422);
  $name=strtolower(ltrim($name,'@'));
  $recipient=query('SELECT id FROM users WHERE username=? AND password_hash IS NOT NULL',[$name])->fetchColumn();
  if(!$recipient)fail('@'.$name.' is not an available account.',422);
  $recipients[$recipient]=true;
 }
 $bytes=null;$width=null;$height=null;$alt='';
 if(isset($data['image'])){
  $image=$data['image'];if(!is_array($image)||!is_string($image['src']??null)||strlen($image['src'])>600000||!preg_match('/^data:image\/jpeg;base64,([A-Za-z0-9+\/=]+)$/',$image['src'],$m))fail('Attach a supported image.',422);
  $bytes=base64_decode($m[1],true);$size=$bytes?@getimagesizefromstring($bytes):false;
  if(!$size||$size[2]!==IMAGETYPE_JPEG||$size[0]>1440||$size[1]>1440)fail('Attach a JPEG no larger than 1440 pixels per side.',422);
  $decoded=@imagecreatefromstring($bytes);if(!$decoded)fail('The image could not be read.',422);
  ob_start();imagejpeg($decoded,null,85);$bytes=ob_get_clean();imagedestroy($decoded);$width=$size[0];$height=$size[1];
  $alt=textField(['alt'=>$image['alt']??''],'alt',0,300);
 }
 $id=bin2hex(random_bytes(16));$q=db()->prepare('INSERT INTO posts(id,user_id,lines,reply_to,image,image_width,image_height,image_alt,created_at) VALUES(?,?,?,?,?,?,?,?,?)');
 db()->beginTransaction();
 try{
  $q->execute([$id,$u['id'],json_encode($lines),$reply,$bytes,$width,$height,$alt,time()]);
  foreach(array_keys($recipients) as $recipient)query('INSERT INTO post_mentions(post_id,user_id) VALUES(?,?)',[$id,$recipient]);
  db()->commit();
 }catch(Throwable $e){db()->rollBack();throw $e;}
 respond(snapshot(),201);
}
if(preg_match('~^/api/images/([a-z0-9]+)$~',$path,$m)&&$method==='GET'){
 $row=query('SELECT image FROM posts WHERE id=?',[$m[1]])->fetch();if(!$row||!$row['image'])fail('Image not found.',404);
 session_write_close();header('Content-Type: image/jpeg');header('Cache-Control: public, max-age=3600');header('Content-Length: '.strlen($row['image']));echo $row['image'];exit;
}
if(preg_match('~^/api/posts/([a-z0-9]+)/(like|bookmark)$~',$path,$m)&&$method==='POST'){
 $u=requireUser();$data=body();if(!is_bool($data['active']??null))fail('Choose an active state.');
 if(!query('SELECT id FROM posts WHERE id=?',[$m[1]])->fetch())fail('Post not found.',404);
 $table=$m[2]==='like'?'likes':'bookmarks';
 query($data['active']?"INSERT OR IGNORE INTO $table(user_id,post_id) VALUES(?,?)":"DELETE FROM $table WHERE user_id=? AND post_id=?",[$u['id'],$m[1]]);respond(snapshot());
}
if(preg_match('~^/api/follows/([a-z0-9_]{3,24})$~',$path,$m)&&$method==='POST'){
 $u=requireUser();$data=body();if(!is_bool($data['active']??null))fail('Choose an active state.');
 $followed=query('SELECT id FROM users WHERE username=?',[$m[1]])->fetch();if(!$followed)fail('Account not found.',404);if($followed['id']===$u['id'])fail('You cannot follow your own account.');
 query($data['active']?'INSERT OR IGNORE INTO follows(user_id,followed_id) VALUES(?,?)':'DELETE FROM follows WHERE user_id=? AND followed_id=?',[$u['id'],$followed['id']]);respond(snapshot());
}
fail('Not found.',404);
