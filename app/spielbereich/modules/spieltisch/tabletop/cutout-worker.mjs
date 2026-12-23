/** Cuts figures out in the background, so the table keeps moving. */
import {cutImage} from './cutout.mjs';
self.onmessage=async({data:{id,file}})=>{try{self.postMessage({id,...await cutImage(file)});}catch(error){self.postMessage({id,error:String(error?.message||error)});}};
