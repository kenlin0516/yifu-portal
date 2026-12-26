'use strict';
(()=>{
const YIFU_TARGET='http://yifucar.ddns.net:3000';
const $=id=>document.getElementById(id);
const form=$('loginForm'), role=$('role'), pwd=$('pwd'), login=$('btnLogin'), logout=$('btnLogout'), entry=$('gotoYifu'), badge=$('statusBadge'), msg=$('message'), toggle=$('togglePwd');
 const accountKey='yifu-entry-account';
 const accounts={'1':'一般使用者一','2':'一般使用者二'};
 let current={ok:false};
 function clearAccount(){sessionStorage.removeItem(accountKey);}
function message(text='',error=false){msg.textContent=text;msg.classList.toggle('error',error);}
function showState(state){current=state;badge.classList.toggle('signed',state.ok);badge.querySelector('span').textContent=state.ok?'已登入 · '+(state.role==='admin'?'管理員':accounts[state.account]):'未登入';entry.disabled=!state.ok;logout.hidden=!state.ok;form.hidden=state.ok;$('entryHint').textContent=state.ok?'點擊入口，即可在新分頁開啟管理系統。':'登入後開啟系統（新分頁）';$('loginTitle').textContent=state.ok?'登入成功':'歡迎回來';document.querySelector('.hint').textContent=state.ok?'你已登入，可以進入管理系統。':'請選擇身分並輸入登入密碼。';}
 async function refresh(){
   try{
     const state=await Auth.getCurrent();
     if(state.ok && state.role==='admin') return showState(state);
     const account=sessionStorage.getItem(accountKey);
     if(state.ok && state.role==='user' && Object.hasOwn(accounts,account)) return showState({...state,account});
     showState({ok:false});
   }catch(e){Auth.logout();clearAccount();showState({ok:false});}
 }
toggle.addEventListener('click',()=>{const visible=pwd.type==='password';pwd.type=visible?'text':'password';toggle.textContent=visible?'隱藏':'顯示';toggle.setAttribute('aria-pressed',String(visible));});
form.addEventListener('submit',async e=>{e.preventDefault();login.disabled=true;message('登入中…');try{const selected=role.value;
 const account=/^user-([12])$/.exec(selected)?.[1];
 if(selected!=='admin' && !account){message('請選擇登入身分。',true);return;}
 const result=await Auth.loginWithPassword(account?'user':'admin',pwd.value);if(!result.ok){message(result.message||'登入失敗',true);pwd.focus();return;}if(account)sessionStorage.setItem(accountKey,account);else clearAccount();pwd.value='';pwd.type='password';toggle.textContent='顯示';toggle.setAttribute('aria-pressed','false');await refresh();if(current.ok){message('');entry.focus();}else message('登入驗證失敗，請再試一次。',true);}catch(e){message('登入失敗，請使用 HTTPS 網址並重試。',true);}finally{login.disabled=false;}});
logout.addEventListener('click',()=>{Auth.logout();clearAccount();showState({ok:false});message('已登出入口。');role.focus();});
entry.addEventListener('click',()=>{if(!current.ok)return;const url=new URL('/sso/consume',YIFU_TARGET);
 url.searchParams.set('jwt',current.token);
 url.searchParams.set('redirect','/');
 if(current.role==='user'){
   if(!Object.hasOwn(accounts,current.account)) return;
   url.searchParams.set('u',current.account);
 }
 window.open(url.href,'_blank','noopener,noreferrer');});
window.addEventListener('focus',refresh);setInterval(refresh,60000);refresh();

})();
