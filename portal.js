'use strict';

(()=>{
  const YIFU_TARGET='http://yifucar.ddns.net:3000';
  const $=id=>document.getElementById(id);
  const form=$('loginForm'), role=$('role'), pwd=$('pwd'), login=$('btnLogin');
  const logout=$('btnLogout'), entry=$('gotoYifu'), badge=$('statusBadge'), msg=$('message'), toggle=$('togglePwd');
  const accountKey='yifu-entry-account';
  const verifierKey='yifu-entry-password-check';
  const rememberedAccountKey='yifu-portal-last-successful-account';
  let accounts=new Map();
  let menuReady=false;
  let current={ok:false};
  let selectedManually=false;
  const editor=initPortalAccountsEditor([],replaceOptions);

  function replaceOptions(entries){
    const selected=role.value;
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
      const response=await fetch('portal-accounts.json',{cache:'no-store'});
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
    entry.disabled=!state.ok;
    logout.hidden=!state.ok;
    form.hidden=state.ok;
    $('entryHint').textContent=state.ok?'點擊入口，即可在新分頁開啟管理系統。':'登入後開啟系統（新分頁）';
    $('loginTitle').textContent=state.ok?'登入成功':'歡迎回來';
    document.querySelector('.hint').textContent=state.ok?'你已登入，可以進入管理系統。':'請選擇身分並輸入登入密碼。';
  }
  const stamp=verifier=>verifier?verifier.salt+':'+verifier.hash:null;
  async function refresh(){
    try{
      const state=await Auth.getCurrent();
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
    if(login.disabled) return;
    login.disabled=true;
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
      const result=await checkPassword(row,secret);
      if(!result.ok){message(result.message||'登入失敗。',true);pwd.focus();return;}
      clearAccount();
      if(row) sessionStorage.setItem(accountKey,account);
      if(row?.entryVerifier) sessionStorage.setItem(verifierKey,stamp(row.entryVerifier));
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
    }finally{login.disabled=false;}
  });
  logout.addEventListener('click',()=>{
    Auth.logout();
    clearAccount();
    showState({ok:false});
    if(menuReady) selectRememberedAccount();
    message('已登出入口。');
    role.focus();
  });
  entry.addEventListener('click',()=>{
    if(!current.ok) return;
    const url=new URL('/sso/consume',YIFU_TARGET);
    url.searchParams.set('jwt',current.token);
    url.searchParams.set('redirect','/');
    if(current.role==='user'){
      if(!accounts.has(current.account)) return;
      url.searchParams.set('u',current.account);
    }
    window.open(url.href,'_blank','noopener,noreferrer');
  });
  window.addEventListener('focus',()=>{if(menuReady) refresh();});
  setInterval(refresh,60000);
  loadAccounts().then(refresh);
})();
