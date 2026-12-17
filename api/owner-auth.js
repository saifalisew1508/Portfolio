const crypto=require('node:crypto');
const {OAuth2Client}=require('google-auth-library');
const rnd=()=>crypto.randomBytes(32).toString('base64url'),hash=s=>crypto.createHash('sha256').update(s).digest('base64url');
const env=k=>process.env[k]||'';
function cookie(req,name){return (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
function setCookie(res,name,value,age){const old=res.getHeader('Set-Cookie')||[];res.setHeader('Set-Cookie',[...old,name+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age]);}
function origin(){const s=env('OWNER_ORIGIN');if(!/^https:\/\/[a-z0-9.-]+$/i.test(s))throw Error('Owner origin not configured');return s;}
function provider(p){if(!['google','github'].includes(p))throw Error('Invalid provider');const u=p.toUpperCase();const id=env(u+'_CLIENT_ID'),secret=env(u+'_CLIENT_SECRET');if(!id||!secret||!env(p==='google'?'OWNER_GOOGLE_EMAIL':'OWNER_GITHUB_ID'))throw Error('Provider not configured');return {id,secret,redirect:origin()+'/api/owner-auth?action=callback&provider='+p};}
function signature(s){const key=env('OWNER_SESSION_SECRET');if(key.length<32)throw Error('Session secret missing');return crypto.createHmac('sha256',key).update(s).digest('base64url');}
function seal(kind,value,ttl){const s=Buffer.from(JSON.stringify({kind,value,exp:Math.floor(Date.now()/1000)+ttl})).toString('base64url');return s+'.'+signature(s);}
function unseal(token,kind){if(typeof token!=='string'||token.length>4096)return null;const parts=token.split('.');if(parts.length!==2)return null;const [s,mac]=parts;const expected=signature(s);if(mac.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(mac),Buffer.from(expected)))return null;try{const d=JSON.parse(Buffer.from(s,'base64url'));return d.kind===kind&&d.exp>Math.floor(Date.now()/1000)?d.value:null;}catch{return null;}}
async function session(req){const v=unseal(cookie(req,'__Host-owner'),'session');return v==='owner'?v:null;}
async function login(res){setCookie(res,'__Host-owner',seal('session','owner',3600),3600);}
async function challenge(req,res,kind,value){setCookie(res,'__Host-owner-'+kind,seal(kind,value,300),300);}
async function consume(req,res,kind){const v=unseal(cookie(req,'__Host-owner-'+kind),kind);setCookie(res,'__Host-owner-'+kind,'',0);if(!v)throw Error('Expired or invalid challenge');return v;}
async function jsonFetch(url,options){const r=await fetch(url,{...options,signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Provider request failed');return r.json();}
module.exports=async(req,res)=>{
res.setHeader('Cache-Control','no-store');const a=req.query.action,p=req.query.provider;
try{
if(a==='status'&&req.method==='GET'){let authenticated=false;try{authenticated=!!await session(req)}catch{}return res.json({authenticated,google:!!(env('OWNER_SESSION_SECRET').length>=32&&env('OWNER_ORIGIN')&&env('GOOGLE_CLIENT_ID')&&env('GOOGLE_CLIENT_SECRET')&&env('OWNER_GOOGLE_EMAIL')),github:!!(env('OWNER_SESSION_SECRET').length>=32&&env('OWNER_ORIGIN')&&env('GITHUB_CLIENT_ID')&&env('GITHUB_CLIENT_SECRET')&&env('OWNER_GITHUB_ID'))});}
const base=origin(),rpID=new URL(base).hostname;
if(req.headers.host!==rpID)return res.status(400).json({error:'Use configured owner domain'});
if(a==='start'&&req.method==='GET'){const c=provider(p),state=rnd(),verifier=rnd(),nonce=rnd();await challenge(req,res,'oauth',{p,state,verifier,nonce});const url=new URL(p==='google'?'https://accounts.google.com/o/oauth2/v2/auth':'https://github.com/login/oauth/authorize');for(const [k,v] of Object.entries({client_id:c.id,redirect_uri:c.redirect,response_type:'code',scope:p==='google'?'openid email':'read:user',state,code_challenge:hash(verifier),code_challenge_method:'S256'}))url.searchParams.set(k,v);if(p==='google'){url.searchParams.set('nonce',nonce);url.searchParams.set('prompt','select_account');}return res.redirect(302,url.href);}
if(a==='callback'&&req.method==='GET'){const c=provider(p),x=await consume(req,res,'oauth');if(x.p!==p||x.state!==req.query.state||typeof req.query.code!=='string')throw Error('Invalid callback');const body=new URLSearchParams({client_id:c.id,client_secret:c.secret,code:req.query.code,redirect_uri:c.redirect,code_verifier:x.verifier,grant_type:'authorization_code'});const token=await jsonFetch(p==='google'?'https://oauth2.googleapis.com/token':'https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body});if(p==='google'){const ticket=await new OAuth2Client(c.id).verifyIdToken({idToken:token.id_token,audience:c.id});const u=ticket.getPayload();if(String(u.email||'').toLowerCase()!==env('OWNER_GOOGLE_EMAIL').toLowerCase()||u.nonce!==x.nonce||u.email_verified!==true)throw Error('Not owner');}else{const u=await jsonFetch('https://api.github.com/user',{headers:{Authorization:'Bearer '+token.access_token,Accept:'application/vnd.github+json','User-Agent':'Portfolio-owner'}});if(String(u.id)!==env('OWNER_GITHUB_ID'))throw Error('Not owner');}await login(res);return res.redirect(302,'/owner');}
if(req.method!=='POST'||req.headers.origin!==base)return res.status(403).json({error:'Request rejected'});
if(a==='logout'){setCookie(res,'__Host-owner','',0);return res.json({ok:true});}
return res.status(404).json({error:'Unknown action'});
}catch(e){if(a==='callback')return res.redirect(302,'/owner?error=login');return res.status(400).json({error:'Authentication unavailable or verification failed. Check configuration and retry.'});}
};