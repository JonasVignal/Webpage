const fs=require('fs');const {parseDocument}=require('htmlparser2');
const files=process.argv.slice(2);
for(const f of files){const src=fs.readFileSync(f,'utf8');const doc=parseDocument(src,{withStartIndices:true});const out=[];
(function walk(n,inEt,inMain,skip){for(const c of n.children||[]){
 if(c.type==='text'){const t=c.data.replace(/\s+/g,' ').trim();if(inMain&&!inEt&&!skip&&/[A-Za-zÆØÅæøå]{3}/.test(t))out.push(t);}
 else if(c.type==='tag'){const et=inEt||('data-et' in c.attribs);const sk=skip||['script','style','svg','nav','footer','header','head'].includes(c.name)||(c.attribs.class||'').includes('rp-crumbs');
  const m=inMain||c.name==='main';walk(c,et,m,sk);}}})(doc,false,false,false);
 if(out.length)console.log('==',f,'\n'+out.map(x=>'  '+JSON.stringify(x)).join('\n'));}
