'use strict';

(()=>{
  const YIFU_TARGET='http://yifucar.ddns.net:3000';
  if(/^#ready-[a-f0-9-]{36}$/.test(location.hash)){
    document.addEventListener('DOMContentLoaded',()=>{document.body.textContent='連線成功，正在進入管理系統…';});
    return;
  }
  const menuRequest=fetch('portal-accounts.json',{cache:'no-store'}).catch(()=>null);
  document.addEventListener('DOMContentLoaded',()=>{
  let ready=false, signingIn=false, refreshing=null;
  let pendingAccount='';
  const $=id=>document.getElementById(id);
  const form=$('loginForm'), role=$('role'), pwd=$('pwd'), login=$('btnLogin');
  const logout=$('btnLogout'), entry=$('gotoYifu'), badge=$('statusBadge'), msg=$('message'), toggle=$('togglePwd');
  const retryLogout=$('retryMainLogout');
  const accountKey='yifu-entry-account';
  const verifierKey='yifu-entry-password-check';
  const rememberedAccountKey='yifu-portal-last-successful-account';
  const logoutMarkerKey='yifu-portal-logout-mark';
  const pendingLogoutKey='yifu-portal-main-logout-pending';
  const entryClickKey='yifu-portal-entry-click';
  const trustedMainOrigins=new Set([YIFU_TARGET,'http://127.0.0.1:3000','http://localhost:3000']);
  let logoutChannel;
  let entryAllowedAt=0, checking=false;
  const notice=$('serverNotice'), retry=$('retryServer');
  retry.onclick=()=>entry.click();
  let sessionGeneration=0;
  try{logoutChannel=new BroadcastChannel('yifu-portal-session');}catch{}
  let accounts=new Map();
  let menuReady=false;
  let current={ok:false};
  let selectedManually=false;
  const editor=initPortalAccountsEditor([],replaceOptions);

  pwd.addEventListener('keydown',event=>{
    if(ready||event.key!=='Enter'||event.isComposing) return;
    event.preventDefault();
    if(!pwd.value) return;
    try{pendingAccount=localStorage.getItem(rememberedAccountKey)||'';}catch{}
    message(pendingAccount?'正在確認上次登入的身分…':'身分載入後請確認帳號，再按登入。');
  });
  pwd.addEventListener('input',()=>{pendingAccount='';});
  function replaceOptions(entries){
    const selected=role.value||'user-1';
    const ordered=entries.filter(row=>row.enabled!==false&&row.disabled!==true)
      .sort((a,b)=>Number(a.id)-Number(b.id));
    accounts=new Map(ordered.map(row=>[row.id,row]));
    role.replaceChildren(...ordered.map(({id,label})=>new Option(label,'user-'+id)),new Option('管理員','admin'));
    if(Array.from(role.options).some(option=>option.value===selected)) role.value=selected;
  }
  function selectRememberedAccount(){
    try{
      const value=localStorage.getItem(rememberedAccountKey);
      if(Array.from(role.options).some(option=>option.value===value&&!option.disabled)) role.value=value;
    }catch{}
  }
  function rememberSuccessfulAccount(value){
    try{localStorage.setItem(rememberedAccountKey,value);}catch{}
  }
  role.addEventListener('change',()=>{selectedManually=true;});
  async function loadAccounts(){
    try{
      const response=await menuRequest;
      if(!response.ok) throw new Error('OPTIONS');
      const rows=await response.json();
      if(!Array.isArray(rows)||rows.some(row=>typeof row?.id!=='string'||!(/^[1-9][0-9]{0,14}$/).test(row.id)||
        typeof row.label!=='string'||!row.label.trim()||row.label.length>48||
        (Object.hasOwn(row,'entryVerifier')&&!PortalPasswordCheck.validVerifier(row.entryVerifier)))||
        new Set(rows.map(row=>row.id)).size!==rows.length) throw new Error('OPTIONS');
      menuReady=true;
      replaceOptions(rows);
      if(!selectedManually) selectRememberedAccount();
      editor.setEntries(rows);
    }catch{
      role.replaceChildren($('fallbackRoles').content.cloneNode(true));
      message('暫時無法載入一般使用者清單。請重新整理後再試。',true);

    }
  }
  function clearAccount(){
    sessionStorage.removeItem(accountKey);
    sessionStorage.removeItem(verifierKey);
  }
  function message(text='',error=false){
    msg.textContent=text;
    msg.classList.toggle('error',error);
  }
  function showState(state){
    current=state;
    editor.setAdmin(menuReady&&state.ok&&state.role==='admin');
    badge.classList.toggle('signed',state.ok);
    badge.querySelector('span').textContent=state.ok?'已登入 · '+(state.role==='admin'?'管理員':accounts.get(state.account)?.label):'未登入';
    entry.disabled=checking||!state.ok;
    if(!state.ok) notice.hidden=true;
    $('switchAccount').hidden=logout.hidden=!state.ok;
    form.hidden=state.ok;
    $('entryHint').textContent=state.ok?'點擊入口，即可在新分頁開啟管理系統。':'登入後開啟系統（新分頁）';
    $('loginTitle').textContent=state.ok?'登入成功':'歡迎回來';
    document.querySelector('.hint').textContent=state.ok?'你已登入，可以進入管理系統。':'請選擇身分並輸入登入密碼。';
  }
  const stamp=verifier=>verifier?verifier.salt+':'+verifier.hash:null;
  function storedLogoutMarker(){
    try{return localStorage.getItem(logoutMarkerKey)||'';}catch{return '';}
  }
  function clearPortalSession(keepInput=false){
    sessionGeneration++;
    Auth.logout();
    clearAccount();
    if(!keepInput) pwd.value='';
    showState({ok:false});
    if(menuReady) selectRememberedAccount();
  }
  function applySharedLogout(marker){
    if(typeof marker!=='string'||!marker||marker===sessionStorage.getItem(logoutMarkerKey)) return;
    sessionStorage.setItem(logoutMarkerKey,marker);
    clearPortalSession(!ready&&!current.ok);
    if(ready) message('已登出前站。');
  }
  function broadcastLogout(){
    const marker=crypto.randomUUID();
    try{localStorage.setItem(logoutMarkerKey,marker);}catch{}
    logoutChannel?.postMessage(marker);
    applySharedLogout(marker);
  }
  window.addEventListener('storage',event=>{
    if(event.key===logoutMarkerKey&&event.newValue===storedLogoutMarker()) applySharedLogout(event.newValue);
  });
  if(logoutChannel) logoutChannel.onmessage=event=>applySharedLogout(storedLogoutMarker()||event.data);
  function goToMainLogout(){
    broadcastLogout();
    sessionStorage.setItem(pendingLogoutKey,'1');
    retryLogout.hidden=false;
    message('前站已登出。請在主站頁面確認登出。');
    location.assign(YIFU_TARGET+'/portal/logout');
  }

  const returnedFromLogout=location.hash==='#main-signed-out';
  let confirmedMainLogout=false;
  if(returnedFromLogout){
    try{confirmedMainLogout=trustedMainOrigins.has(new URL(document.referrer).origin);}catch{}
    history.replaceState(null,'',location.pathname+location.search);
    if(confirmedMainLogout){
      broadcastLogout();
      sessionStorage.removeItem(pendingLogoutKey);
    }
  }
  function backgroundRefresh(){
    if(!ready||signingIn||refreshing) return;
    refreshing=refresh().finally(()=>{refreshing=null;});
  }
  async function refresh(){
    try{
      applySharedLogout(storedLogoutMarker());
      const generation=sessionGeneration;
      const state=await Auth.getCurrent();
      if(generation!==sessionGeneration) return;
      if(state.ok&&state.role==='admin') return showState(state);
      const account=sessionStorage.getItem(accountKey);
      const row=accounts.get(account);
      if(state.ok&&state.role==='user'&&menuReady&&row&&sessionStorage.getItem(verifierKey)===stamp(row.entryVerifier)) {
        return showState({...state,account});
      }
    }catch{}
    Auth.logout();
    clearAccount();
    showState({ok:false});
  }

  async function checkPassword(row,secret){
    if(!row?.entryVerifier) return Auth.loginWithPassword(row?'user':'admin',secret);
    if(!await PortalPasswordCheck.matches(secret,row.entryVerifier)) {
      return {ok:false,message:'這個身分的前台密碼錯誤。'};
    }
    // This is the original shared role session. The local check only controls this page.
    const token=await Auth.issueToken('user');
    sessionStorage.setItem('role','user');
    sessionStorage.setItem('token',token);
    return {ok:true};
  }
  toggle.addEventListener('click',()=>{
    const visible=pwd.type==='password';
    pwd.type=visible?'text':'password';
    toggle.textContent=visible?'隱藏':'顯示';
    toggle.setAttribute('aria-pressed',String(visible));
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!ready||signingIn||login.disabled) return;
    signingIn=role.disabled=login.disabled=true;
    message('登入中…');
    try{
      const selected=role.value;
      const account=/^user-([1-9][0-9]{0,14})$/.exec(selected)?.[1];
      const row=accounts.get(account);
      if(selected!=='admin'&&!row){
        message(menuReady?'請選擇登入身分。':'無法載入一般使用者清單，請先重新整理。',true);
        return;
      }
      const secret=pwd.value;
      pwd.value='';
      pwd.type='password';
      toggle.textContent='顯示';
      toggle.setAttribute('aria-pressed','false');
      const generation=sessionGeneration;
      // getCurrent can clear an expired session. Finish it before issuing a new token.
      if(refreshing) await refreshing;
      if(generation!==sessionGeneration) return;
      const result=await checkPassword(row,secret);
      if(generation!==sessionGeneration){clearPortalSession();return;}
      if(!result.ok){message(result.message||'登入失敗。',true);pwd.focus();return;}
      clearAccount();
      if(row) sessionStorage.setItem(accountKey,account);
      if(row?.entryVerifier) sessionStorage.setItem(verifierKey,stamp(row.entryVerifier));
      sessionStorage.setItem(logoutMarkerKey,storedLogoutMarker());
      await refresh();
      if(current.ok){
        if(account?current.role==='user'&&current.account===account:current.role==='admin'){
          rememberSuccessfulAccount(selected);
        }
        sessionStorage.removeItem(pendingLogoutKey);
        retryLogout.hidden=true;
        message('');entry.focus();
      }
      else message('登入驗證失敗，請再試一次。',true);
    }catch{
      message('登入失敗，請使用 HTTPS 網址並重試。',true);
    }finally{signingIn=role.disabled=login.disabled=false;}
  });
  $('switchAccount').addEventListener('click',()=>{
    broadcastLogout();
    sessionStorage.removeItem(pendingLogoutKey);
    retryLogout.hidden=true;
    entryAllowedAt=0;
    try{localStorage.removeItem(entryClickKey);}catch{}
    pwd.type='password';
    toggle.textContent='顯示';
    toggle.setAttribute('aria-pressed','false');
    message('請選擇帳號。主站會在你重新進入後切換身分。');
    role.focus();
  });
  logout.addEventListener('click',goToMainLogout);
  retryLogout.addEventListener('click',goToMainLogout);
  entry.addEventListener('click',()=>{
    if(!current.ok) return;
    const url=new URL('/sso/consume',YIFU_TARGET);
    url.searchParams.set('jwt',current.token);
    url.searchParams.set('redirect','/');
    if(current.role==='user'){
      if(!accounts.has(current.account)) return;
      url.searchParams.set('u',current.account);
    }
    const now=Date.now();
    if(now<entryAllowedAt) return;
    try{
      if(now<Number(localStorage.getItem(entryClickKey)||0)) return;
      localStorage.setItem(entryClickKey,String(now+2000));
    }catch{}
    entryAllowedAt=now+2000;
    const tab=window.open('about:blank','_blank');
    if(!tab){
      entryAllowedAt=0;
      message('請允許此網站開啟新分頁，再點一次系統入口。',true);
      return;
    }
    tab.opener=null;
    const nonce=crypto.randomUUID();
    const generation=sessionGeneration, token=current.token, account=current.account;
    const deadline=setTimeout(()=>{tab.close();finish(true);},3000);
    notice.hidden=true;
    checking=entry.disabled=true;
    message('正在確認管理系統連線…');
    const finish=(failed=false)=>{
      clearTimeout(deadline);
      clearInterval(timer);
      checking=false;
      entry.disabled=!current.ok;
      message('');
      notice.hidden=!failed||!current.ok;
    };
    const timer=setInterval(()=>{
      if(generation!==sessionGeneration||!current.ok||token!==current.token||account!==current.account){
        tab.close();finish();return;
      }
      if(tab.closed){finish(true);return;}
      try{
        if(tab.location.origin!==location.origin||tab.location.hash!=='#ready-'+nonce) return;
        tab.location.replace(url.href);
        finish();
      }catch{ /* The browser isolates the main site until it redirects back. */ }
    },100);
    tab.location.replace(YIFU_TARGET+'/portal/ready?id='+nonce);
  });
  window.addEventListener('focus',backgroundRefresh);
  window.addEventListener('pageshow',event=>{if(event.persisted) backgroundRefresh();});
  setInterval(backgroundRefresh,60000);
  loadAccounts().then(async()=>{
    await refresh();
    ready=true;
    role.disabled=login.disabled=false;
    role.removeAttribute('aria-busy');
    if(pendingAccount&&!current.ok&&menuReady&&role.value===pendingAccount&&pwd.value){
      form.requestSubmit();
      return;
    }
    if(pendingAccount&&!current.ok&&menuReady) message('請確認登入身分後再登入。',true);
    if(confirmedMainLogout){
      message('已登出前站及目前主站網址。');
    }else if(sessionStorage.getItem(pendingLogoutKey)||returnedFromLogout){
      retryLogout.hidden=false;
      message('尚未確認主站登出，可前往主站完成。',true);
    }
  });
  },{once:true});
})();
