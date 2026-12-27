'use strict';

const PortalPasswordCheck=(()=>{
  const scheme='pbkdf2-sha256-v1';
  const iterations=600000;
  const encoder=new TextEncoder();
  const toHex=bytes=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
  const fromHex=value=>Uint8Array.from(value.match(/../g),pair=>parseInt(pair,16));
  function validVerifier(value){
    return value?.scheme===scheme && value.iterations===iterations &&
      typeof value.salt==='string' && /^[0-9a-f]{32}$/.test(value.salt) &&
      typeof value.hash==='string' && /^[0-9a-f]{64}$/.test(value.hash);
  }
  function normalize(value){
    if(!validVerifier(value)) throw new Error('PASSWORD_FORMAT');
    return {scheme,iterations,salt:value.salt,hash:value.hash};
  }
  async function derive(password,salt){
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations},key,256);
    return new Uint8Array(bits);
  }
  function validPassword(password){
    return typeof password==='string'&&password.length>=3&&password.length<=128&&Boolean(password.trim());
  }
  async function create(password){
    if(!validPassword(password)) throw new Error('PASSWORD_LENGTH');
    if(await Auth.sha256(password)===AUTH_CONFIG.userHash) throw new Error('PASSWORD_IS_SHARED');
    const salt=crypto.getRandomValues(new Uint8Array(16));
    return {scheme,iterations,salt:toHex(salt),hash:toHex(await derive(password,salt))};
  }
  async function matches(password,verifier){
    if(!validPassword(password)||!validVerifier(verifier)) return false;
    if(await Auth.sha256(password)===AUTH_CONFIG.userHash) return false;
    const actual=await derive(password,fromHex(verifier.salt));
    const expected=fromHex(verifier.hash);
    let mismatch=0;
    for(let index=0;index<expected.length;index++) mismatch|=actual[index]^expected[index];
    return mismatch===0;
  }
  return {normalize,validVerifier,validPassword,create,matches};
})();
