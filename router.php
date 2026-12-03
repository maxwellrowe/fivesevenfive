<?php
declare(strict_types=1);
header('X-Content-Type-Options: nosniff');header('X-Frame-Options: DENY');header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
$path=rawurldecode(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH)??'/');
try{
 if($path==='/healthz'){
  require __DIR__.'/server/bootstrap.php';
  db()->query('SELECT 1')->fetchColumn();
  respond(['status'=>'ok']);
 }
 if(str_starts_with($path,'/api/')){require __DIR__.'/server/api.php';exit;}
 $file=$path==='/'?'index.html':ltrim($path,'/');
 $allowed=['index.html','brand.html','app.js','accounts.js','theme.js','style.css'];
 if(!in_array($file,$allowed,true)&&!preg_match('~^assets/(?:bootstrap\.min\.css|brand/[a-z-]+\.svg)$~',$file)){http_response_code(404);echo 'Not found';exit;}
 $full=__DIR__.'/'.$file;if(!is_file($full)){http_response_code(404);exit;}
 $types=['html'=>'text/html; charset=utf-8','js'=>'text/javascript; charset=utf-8','css'=>'text/css; charset=utf-8','svg'=>'image/svg+xml'];
 header('Content-Type: '.$types[pathinfo($full,PATHINFO_EXTENSION)]);header('Cache-Control: no-cache');readfile($full);
}catch(Throwable $e){error_log('Haiku server error: '.$e->getMessage());http_response_code(500);header('Content-Type: application/json');echo json_encode(['error'=>'The server could not complete this request. Please try again.']);}
