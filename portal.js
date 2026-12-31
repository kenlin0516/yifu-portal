'use strict';

(()=>{
  const YIFU_TARGET='http://yifucar.ddns.net:3000';

  // The foreground tab must be able to finish while the opener is suspended.
  const handoffKey='yifu-entry-handoff';
  const signalKey='yifu-entry-status-';
  if(/^#ready-[a-f0-9-]{36}$/.test(location.hash)){
    const id=location.hash.slice(7);
    let started=false;
    try{
      const draft=JSON.parse(sessionStorage.getItem(handoffKey));
      sessionStorage.removeItem(handoffKey);
      if(draft?.id===id && draft.expires>Date.now() &&
         localStorage.getItem(signalKey+id)==='pending' &&
         draft.marker===localStorage.getItem('yifu-portal-logout-mark')){
        const target=new URL('/sso/consume',YIFU_TARGET);
        target.searchParams.set('jwt',draft.token);
        target.searchParams.set('redirect','/');
        if(draft.account) target.searchParams.set('u',draft.account);
        localStorage.setItem(signalKey+id,'sent');
        location.replace(target.href);
        started=true;
      }
    }catch{}
    document.addEventListener('DOMContentLoaded',()=>{
      document.body.textContent=started?'連線成功，正在進入管理系統…':'此次連線已失效，請回到入口重新進入。';
      const back=document.createElement('a');
      back.href=location.pathname;
      back.textContent='返回入口';
      document.body.append(' ',back);
    });
    return;
  }
  const menuRequest=fetch('portal-accounts.json',{cache:'no-store'}).catch(()=>null);
  document.addEventListener('DOMContentLoaded',()=>{
  // Keep mobile navigation in the user's active tab and original click.
  const directEntry=!!navigator.userAgentData?.mobile ||
    /Android|iPhone|iPod|iPad|Mobile/i.test(navigator.userAgent) ||
    navigator.maxTouchPoints>1 || matchMedia('(pointer: coarse)').matches ||
    matchMedia('(max-width: 760px)').matches;
  let ready=false, signingIn=false, refreshing=null;
  let pendingAccount='';
  const $=id=>document.getElementById(id);
  const form=$('loginForm'), role=$('role'), pwd=$('pwd'), login=$('btnLogin');
  const logout=$('btnLogout'), entry=$('gotoYifu'), badge=$('statusBadge'), msg=$('message'), toggle=$('togglePwd');
  const accountKey='yifu-entry-account';
  const verifierKey='yifu-entry-password-check';
  const rememberedAccountKey='yifu-portal-last-successful-account';
  const logoutMarkerKey='yifu-portal-logout-mark';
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

  // Mobile keyboards and password managers can commit the final edit after submit.
  let composing=false, lastEdit=0;
  pwd.addEventListener('compositionstart',()=>{composing=true;});
  pwd.addEventListener('compositionend',()=>{composing=false;lastEdit=performance.now();});
  pwd.addEventListener('keydown',event=>{
    if(ready||event.key!=='Enter'||event.isComposing) return;
    event.preventDefault();
    if(!pwd.value) return;
    try{pendingAccount=localStorage.getItem(rememberedAccountKey)||'';}catch{}
    message(pendingAccount?'正在確認上次登入的身分…':'身分載入後請確認帳號，再按登入。');
  });
  pwd.addEventListener('input',()=>{pendingAccount='';lastEdit=performance.now();});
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
    logout.hidden=!state.ok;
    form.hidden=state.ok;
    $('entryHint').textContent=directEntry?(state.ok?'點擊入口，直接在此頁開啟管理系統。':'登入後開啟系統'):state.ok?'點擊入口，即可在新分頁開啟管理系統。':'登入後開啟系統（新分頁）';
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
    if(ready) message('');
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
  const returnedFromLogout=location.hash==='#main-signed-out';
  let confirmedMainLogout=false;
  if(returnedFromLogout){
    try{confirmedMainLogout=trustedMainOrigins.has(new URL(document.referrer).origin);}catch{}
    history.replaceState(null,'',location.pathname+location.search);
    if(confirmedMainLogout){
      broadcastLogout();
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
      const generation=sessionGeneration;
      if(refreshing) await refreshing;
      if(generation!==sessionGeneration) return;
      const start=performance.now();
      const waitInput=()=>new Promise(resolve=>setTimeout(resolve,40));
      // Keep the field editable while iOS commits autofill. Never try a different account.
      let observed=pwd.value, changedAt=start, checked=null, result=null;
      while(true){
        await waitInput();
        if(generation!==sessionGeneration) return;
        const now=performance.now();
        if(role.value!==selected || now-start>2600){
          message('請確認登入身分及密碼後再按登入。',true);
          return;
        }
        if(observed!==pwd.value){observed=pwd.value;changedAt=now;}
        if(composing || now-Math.max(lastEdit,changedAt)<120) continue;
        if(!observed){message('請輸入密碼。',true);return;}
        if(checked!==observed){
          checked=observed;
          result=await checkPassword(row,checked);
          if(generation!==sessionGeneration){clearPortalSession();return;}
          if(role.value!==selected || pwd.value!==checked || composing){
            if(result.ok){Auth.logout();clearAccount();}
            checked=null;
            continue;
          }
          if(result.ok) break;
        }
        // Wait for a delayed replacement only on failure. Never retry an unchanged value.
        if(performance.now()-start>=1200){
          pwd.type='password';
          toggle.textContent='顯示';
          toggle.setAttribute('aria-pressed','false');
          message(result.message||'登入失敗。',true);
          pwd.focus();
          pwd.select();
          return;
        }
      }
      pwd.value='';
      pwd.type='password';
      toggle.textContent='顯示';
      toggle.setAttribute('aria-pressed','false');
      clearAccount();
      if(row) sessionStorage.setItem(accountKey,account);
      if(row?.entryVerifier) sessionStorage.setItem(verifierKey,stamp(row.entryVerifier));
      sessionStorage.setItem(logoutMarkerKey,storedLogoutMarker());
      await refresh();
      if(current.ok){
        if(account?current.role==='user'&&current.account===account:current.role==='admin'){
          rememberSuccessfulAccount(selected);
        }
        message('');entry.focus();
      }
      else message('登入驗證失敗，請再試一次。',true);
    }catch{
      message('登入失敗，請使用 HTTPS 網址並重試。',true);
    }finally{signingIn=role.disabled=login.disabled=false;}
  });
  logout.addEventListener('click',broadcastLogout);
  entry.addEventListener('click',()=>{
    if(!current.ok) return;
    if(current.role==='user'&&!accounts.has(current.account)) return;
    const now=Date.now();
    if(now<entryAllowedAt) return;
    try{
      if(now<Number(localStorage.getItem(entryClickKey)||0)) return;
      localStorage.setItem(entryClickKey,String(now+2000));
    }catch{}
    entryAllowedAt=now+2000;
    if(directEntry){
      const target=new URL('/sso/consume',YIFU_TARGET);
      target.searchParams.set('jwt',current.token);
      target.searchParams.set('redirect','/');
      if(current.role==='user') target.searchParams.set('u',current.account);
      notice.hidden=true;
      const slow=setTimeout(()=>{if(current.ok) notice.hidden=false;},3000);
      window.addEventListener('pagehide',()=>clearTimeout(slow),{once:true});
      location.assign(target.href);
      return;
    }
    const tab=window.open('about:blank','_blank');
    if(!tab){
      entryAllowedAt=0;
      message('請允許此網站開啟新分頁，再點一次系統入口。',true);
      return;
    }
    tab.opener=null;
    const nonce=crypto.randomUUID();
    const generation=sessionGeneration, token=current.token, account=current.account;

    const key=signalKey+nonce;
    try{
      // Only a completion flag is shared. Login data stays in the new tab.
      tab.sessionStorage.setItem(handoffKey,JSON.stringify({
        id:nonce,token,account:current.role==='user'?account:null,
        marker:localStorage.getItem(logoutMarkerKey),expires:now+30000
      }));
      localStorage.setItem(key,'pending');
    }catch{
      tab.close();
      message('無法初始化新分頁，請允許網站儲存資料後再試。',true);
      return;
    }
    notice.hidden=true;
    checking=entry.disabled=true;
    message('正在確認管理系統連線…');
    const finish=(failed=false)=>{
      clearTimeout(deadline);
      clearInterval(timer);
      window.removeEventListener('storage',onSignal);
      try{localStorage.removeItem(key);}catch{}
      checking=false;
      entry.disabled=!current.ok;
      message('');
      notice.hidden=!failed||!current.ok;
    };
    function check(expired=false){
      try{
        if(localStorage.getItem(key)==='sent'){finish();return;}
      }catch{}
      if(generation!==sessionGeneration||!current.ok||token!==current.token||account!==current.account){
        tab.close();finish();return;
      }
      if(tab.closed||expired){tab.close();finish(true);}
    }
    const onSignal=event=>{if(event.key===key) check();};
    window.addEventListener('storage',onSignal);
    const timer=setInterval(()=>check(),250);
    const deadline=setTimeout(()=>check(true),3000);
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
    }
  });
  },{once:true});
})();
