const model = new Supabase.ai.Session('gte-small');
async function embed(text){
 const result=await model.run(text.slice(0,360),{mean_pool:true,normalize:true});
 if(result.length!==384)throw Error('Embedding unavailable');
 return result;
}
Deno.serve(async req=>{
 if(req.method!=='POST')return new Response(null,{status:405});
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const proof=req.headers.get('x-growth-proof');
 if(!key||!proof)return new Response(null,{status:401});
 const check=await fetch(Deno.env.get('SUPABASE_URL')+'/rest/v1/rpc/growth_authorized',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({proof})});
 if(!check.ok||await check.json()!==true)return new Response(null,{status:403});
 try{
 const {text}=await req.json();
 if(typeof text!=='string'||!text.trim())return new Response(null,{status:400});
 return Response.json({vector:Array.from(await embed(text))});
 }catch{return new Response(null,{status:503})}
});
