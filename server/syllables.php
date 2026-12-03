<?php
function syllables(string $text): int {
 $exceptions=['quiet'=>2,'quietly'=>3,'every'=>2,'everything'=>3,'ordinary'=>4,'extraordinary'=>6,'fire'=>1,'hour'=>1,'our'=>1,'flowers'=>2,'flower'=>2,'poem'=>2,'poet'=>2,'haiku'=>2,'leaves'=>1,'carries'=>2,'nothing'=>2,'through'=>1,'evening'=>2,'people'=>2,'different'=>3,'world'=>1,'smile'=>1,'smiles'=>1,'loved'=>1,'walked'=>1,'closed'=>1,'tired'=>1,'beautiful'=>3,'little'=>2,'gentle'=>2,'table'=>2,'another'=>3,'alone'=>2,'home'=>1,'something'=>2,'everyone'=>3,'coffee'=>2];
 preg_match_all("/[a-z]+(?:'[a-z]+)?/",strtolower($text),$matches);$sum=0;
 foreach($matches[0] as $word){if(isset($exceptions[$word])){$sum+=$exceptions[$word];continue;}$word=preg_replace("/'s$/",'',$word);if(strlen($word)<=3){$sum++;continue;}$word=preg_replace('/(?:[^laeiouy]es|ed|[^laeiouy]e)$/','',$word);$word=preg_replace('/^y/','',$word);$sum+=max(1,preg_match_all('/[aeiouy]{1,2}/',$word));}return $sum;
}
function validateLines($lines): array {
 if(!is_array($lines)||count($lines)!==3||array_keys($lines)!==[0,1,2])fail('A haiku needs three lines.');
 foreach([5,7,5] as $i=>$target){
  if(!is_string($lines[$i]))fail('Each line must be text.');$lines[$i]=trim($lines[$i]);
  $plain=str_replace(['’','‘','“','”','–','—','…'],'',$lines[$i]);
  if(mb_strlen($lines[$i])>120||preg_match('/[0-9\x{0080}-\x{10FFFF}\x00-\x1F]/u',$plain)||!preg_match('/[a-z]/i',$plain)||syllables($lines[$i])!==$target)fail('Line '.($i+1).' needs '.$target.' estimated English syllables.',422);
 }return $lines;
}
