import test from 'node:test';
import assert from 'node:assert/strict';
import {figureImage,figureImages,FIGURE_IMAGE_SECTION} from '../domain/standard-figure-images.ts';
import {fileListQuery} from '../domain/file-list.ts';

const links=[
 {typeId:'animal_wolf',tierId:null,fileId:'half',role:'portrait'},
 {typeId:'animal_wolf',tierId:null,fileId:'full',role:'fullbody',catalog:true},
 {typeId:'animal_wolf',tierId:'extreme',fileId:'full-extreme',role:'fullbody',catalog:true},
 {typeId:'animal_rat',tierId:null,fileId:'token',role:'token'},
];
test('half and full body pictures are separate roles of the same figure id',()=>{
 assert.deepEqual(figureImages(links,'animal_wolf','standard'),{portrait:'half',fullbody:'full'});
});
test('a link for exactly this tier wins over the link for every tier',()=>{
 assert.equal(figureImage(links,'animal_wolf','extreme','fullbody'),'full-extreme');
 assert.equal(figureImage(links,'animal_wolf','extreme','portrait'),'half');
});
test('other roles and other figures never stand in for a catalogue picture',()=>{
 assert.deepEqual(figureImages(links,'animal_rat','standard'),{portrait:'',fullbody:''});
 assert.deepEqual(figureImages(links,'animal_bear',null),{portrait:'',fullbody:''});
});
test('catalogue pictures have their own gallery section',()=>{
 assert.equal(FIGURE_IMAGE_SECTION,'figuren');
 assert.match(fileListQuery({id:'gm',gm:true,campaignId:'c'},'').sql,/users\/%\/figuren\/%' THEN 'figuren'/);
});
test('only catalogue links stand in as table picture; remembered pictures stay per figure',()=>{
 const remembered=[{typeId:'security_bouncer',tierId:null,fileId:'mine',role:'fullbody'}];
 assert.equal(figureImages(remembered,'security_bouncer','standard').fullbody,'');
 assert.equal(figureImages([...remembered,{typeId:'security_bouncer',tierId:null,fileId:'cat',role:'fullbody',catalog:true}],'security_bouncer','standard').fullbody,'cat');
});
