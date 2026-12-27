'use strict';

function initPortalAccountsEditor(initial,onPublished){
  const $=id=>document.getElementById(id);
  const trigger=$('managePortalAccounts'), panel=$('portalAccountsEditor'), rows=$('portalAccountRows');
  const preview=$('portalAccountsPreview'), message=$('portalAccountsError'), download=$('downloadPortalAccounts');
  $('portalAccountsDraft').onsubmit=event=>event.preventDefault();
  const openPublish=$('openPortalPublish'), dialog=$('portalPublishDialog'), tokenField=$('portalGithubToken');
  const confirmPublish=$('confirmPortalPublish'), cancelPublish=$('cancelPortalPublish');
  const dialogStatus=$('portalPublishDialogStatus'), publishResult=$('portalPublishResult');
  const githubFile='https://api.github.com/repos/kenlin0516/yifu-portal/contents/portal-accounts.json';
  const githubBranch='main';
  const trustedPage=location.origin==='https://kenlin0516.github.io' &&
    (location.pathname==='/yifu-portal' || location.pathname.startsWith('/yifu-portal/')) &&
    window.isSecureContext;
  let publication=null;
  const adminLabel='管理員';
  const order=entries=>entries.slice().sort((a,b)=>Number(a.id)-Number(b.id));
  let committed=initial;
  let draft=[];
  let rowNumber=0;
  const accountPattern=/^[1-9][0-9]{0,14}$/;
  const digits='零一二三四五六七八九';
  function createDraftRow(id,label){return {id,label,password:'',rowKey:++rowNumber};}
  function defaultLabel(id){
    const number=Number(id);
    if(number<10) return '一般使用者'+digits[number];
    if(number<100) {
      const ten=Math.floor(number/10), one=number%10;
      return '一般使用者'+(ten===1?'':digits[ten])+'十'+(one?digits[one]:'');
    }
    return '一般使用者'+id;
  }
  let administrator=false;

  function validate(){
    const ids=new Set(), labels=new Set([adminLabel]);
    const entries=[], passwords=new Map();
    const published=new Map(committed.map(row=>[row.id,row]));
    for (const row of draft) {
      const id=row.id.trim(), label=row.label.trim();
      const normalizedLabel=label.normalize('NFKC').toLocaleLowerCase('zh-TW');
      if (!accountPattern.test(id)) return {error:'帳號編號須為 1 至 15 位數字，開頭不可為 0。'};
      if (!label || label.length>48) return {error:'請填寫 1 至 48 字的顯示名稱。'};
      if (ids.has(id)) return {error:'帳號編號 '+id+' 重複。'};
      if (labels.has(normalizedLabel)) return {error:'顯示名稱「'+label+'」已使用。'};
      const previous=published.get(id);
      if (!previous&&!row.password) return {error:'請為新增帳號 '+id+' 設定初始前台密碼。'};
      if (row.password&&(row.password.length<12||row.password.length>128||!row.password.trim())) {
        return {error:'帳號 '+id+' 的前台密碼需有 12 至 128 字元。'};
      }
      ids.add(id);
      labels.add(normalizedLabel);
      entries.push(previous?.entryVerifier?{id,label,entryVerifier:previous.entryVerifier}:{id,label});
      if(row.password) passwords.set(id,row.password);
    }
    return {entries:order(entries),passwords};
  }

  function updatePreview(){
    const {entries,passwords,error}=validate();
    message.textContent=error || '';
    message.hidden=!error;
    download.disabled=Boolean(error)||Boolean(passwords?.size);
    download.title=passwords?.size?'密碼有待發布的變更，請用「儲存並發布」。':'';
    openPublish.disabled=Boolean(error)||Boolean(publication);
    preview.replaceChildren();
    if (error) return;
    if (!entries.length) {
      const item=document.createElement('li');
      item.textContent='清單中沒有一般使用者。';
      preview.append(item);
    }
    for (const {id,label,entryVerifier} of entries) {
      const item=document.createElement('li');
      const note=passwords.has(id)?'待設定前台密碼':entryVerifier?'已設定前台密碼':'使用原共用密碼';
      item.textContent=label+'（'+id+'） · '+note;
      preview.append(item);
    }
  }

  function renderRows(){
    rows.replaceChildren();
    draft.forEach((row,index)=>{
      const group=document.createElement('div');
      group.className='accounts-editor-row';
      for(const [field,labelText,maxLength] of [['id','帳號編號',15],['label','顯示名稱',48],['password','前台密碼',128]]){
        const label=document.createElement('label');
        label.textContent=labelText;
        const input=document.createElement('input');
        input.type=field==='password'?'password':'text';
        input.maxLength=maxLength;
        input.value=row[field];
        input.id='portal-menu-'+row.rowKey+'-'+field;
        input.dataset.editorField=field;
        input.autocomplete=field==='password'?'new-password':'off';
        input.spellcheck=false;
        label.htmlFor=input.id;
        input.setAttribute('aria-label','第 '+(index+1)+' 筆'+labelText);
        if (field==='id') input.inputMode='numeric';
        if (field==='password') input.placeholder='新增必填，既有可留空';
        input.oninput=()=>{row[field]=input.value;updatePreview();};
        label.append(input);
        group.append(label);
      }
      const remove=document.createElement('button');
      remove.type='button';
      remove.textContent='移除';
      remove.setAttribute('aria-label','移除第 '+(index+1)+' 筆身分');
      remove.onclick=()=>{
        if (!administrator) return;
        draft.splice(index,1);
        renderRows();
        (rows.children[index]?.querySelector('input')||$('addPortalAccount')).focus();
      };
      group.append(remove);
      rows.append(group);
    });
    updatePreview();
  }

  trigger.onclick=()=>{
    if (!administrator) return;
    const opening=panel.hidden;
    panel.hidden=!opening;
    trigger.setAttribute('aria-expanded',String(opening));
    if (opening) $('portalAccountsHeading').focus();
  };

  $('addPortalAccount').onclick=()=>{
    if (!administrator) return;
    const highest=draft.reduce((maximum,row)=>accountPattern.test(row.id.trim())
      ? Math.max(maximum,Number(row.id.trim())) : maximum,0);
    const candidate=String(highest+1);
    const id=accountPattern.test(candidate)?candidate:'';
    const row=createDraftRow(id,id?defaultLabel(id):'');
    draft.push(row);
    renderRows();
    const field=$('portal-menu-'+row.rowKey+'-id');
    field.scrollIntoView({block:'nearest',inline:'nearest'});
    field.focus({preventScroll:true});
    field.select();
  };

  download.onclick=()=>{
    if (!administrator) return;
    const {entries,passwords}=validate();
    if (!entries||passwords.size) return;
    const blob=new Blob([JSON.stringify(entries,null,2)+String.fromCharCode(10)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const link=document.createElement('a');
    link.href=url;
    link.download='portal-accounts.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };

  function feedback(target,text=''){
    target.textContent=text;
    target.hidden=!text;
  }

  function closePublish(){
    tokenField.value='';
    feedback(dialogStatus);
    if(dialog.open) dialog.close();
  }

  function canonical(entries){
    if (!Array.isArray(entries) || entries.some(row=>typeof row?.id!=='string' ||
        !/^[1-9][0-9]{0,14}$/.test(row.id) || typeof row.label!=='string' ||
        (Object.hasOwn(row,'entryVerifier')&&!PortalPasswordCheck.validVerifier(row.entryVerifier))) ||
        new Set(entries.map(row=>row.id)).size!==entries.length) {
      throw new Error('GitHub 上的清單格式無法辨識，請先確認檔案內容。');
    }
    return JSON.stringify(order(entries).map(({id,label,entryVerifier})=>
      entryVerifier?{id,label,entryVerifier:PortalPasswordCheck.normalize(entryVerifier)}:{id,label}));
  }

  function githubError(status){
    if (status===401) return 'GitHub 權杖無效或已過期。';
    if (status===403 || status===429) return 'GitHub 拒絕操作。請確認儲存庫 Contents 讀寫權限、分支規則或請求限制。';
    if (status===404) return '找不到 main 分支的清單。請先上傳完整入口檔案，並確認權杖可讀取此儲存庫。';
    if (status===409 || status===422) return 'GitHub 未接受更新。清單可能已變更，請先下載草稿，再重新整理後重試。';
    return 'GitHub 暫時無法處理更新，請稍後再試。';
  }

  async function githubRequest(url,options){
    const response=await fetch(url,options);
    if (!response.ok) throw new Error(githubError(response.status));
    return response.json();
  }

  function encodeContent(value){
    const bytes=new TextEncoder().encode(value);
    return btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join(''));
  }

  function parseGitHubFile(item){
    if (item?.type!=='file' || item.path!=='portal-accounts.json' || item.encoding!=='base64' ||
        !/^[a-f0-9]{40,64}$/i.test(item.sha||'') || typeof item.content!=='string') {
      throw new Error('GitHub 回傳的清單版本無法辨識。');
    }
    const bytes=Uint8Array.from(atob(item.content),character=>character.charCodeAt(0));
    const entries=JSON.parse(new TextDecoder().decode(bytes));
    canonical(entries);
    return entries;
  }

  openPublish.onclick=()=>{
    if (!administrator || publication || !validate().entries) return;
    if (!trustedPage) {
      feedback(publishResult,'請從正式 HTTPS GitHub Pages 入口開啟此功能。');
      return;
    }
    tokenField.value='';
    feedback(dialogStatus);
    dialog.showModal();
    tokenField.focus();
  };

  cancelPublish.onclick=()=>{
    if (!publication) closePublish();
  };
  dialog.addEventListener('cancel',event=>{
    event.preventDefault();
    if (!publication) closePublish();
  });
  tokenField.onkeydown=event=>{
    if (event.key==='Enter') {
      event.preventDefault();
      confirmPublish.click();
    }
  };

  confirmPublish.onclick=async()=>{
    if (!administrator || !trustedPage || publication || !dialog.open) return;
    const {entries,passwords}=validate();
    if (!entries) return;
    const token=tokenField.value.trim();
    tokenField.value='';
    if (!token || /\s/.test(token)) {
      feedback(dialogStatus,'請輸入有效的細粒度 GitHub 權杖。');
      return;
    }
    const transaction=new AbortController();
    publication=transaction;
    confirmPublish.disabled=cancelPublish.disabled=openPublish.disabled=true;
    feedback(dialogStatus,'正在讀取 GitHub 上的清單版本…');
    feedback(publishResult);
    const headers={
      Accept:'application/vnd.github+json',
      Authorization:'Bearer '+token,
      'X-GitHub-Api-Version':'2022-11-28',
    };
    const requestOptions={headers,credentials:'omit',cache:'no-store',redirect:'error',
      referrerPolicy:'no-referrer',signal:transaction.signal};
    try {
      const item=await githubRequest(githubFile+'?ref='+githubBranch,requestOptions);
      const remote=parseGitHubFile(item);
      if (canonical(remote)!==canonical(committed)) {
        throw new Error('GitHub 清單或密碼設定已有較新版本。請等 Pages 更新後重新整理，再輸入這次的變更。');
      }
      if (!passwords.size&&canonical(entries)===canonical(remote)) {
        closePublish();
        feedback(publishResult,'清單沒有變更。');
        return;
      }
      const oldRows=new Map(remote.map(row=>[row.id,row]));
      const merged=entries.map(row=>({...oldRows.get(row.id),...row}));
      if(passwords.size) feedback(dialogStatus,'正在處理前台密碼…');
      for(const row of merged){
        if(!administrator||transaction.signal.aborted) return;
        if(passwords.has(row.id)){
          try {row.entryVerifier=await PortalPasswordCheck.create(passwords.get(row.id));}
          catch(error){
            if(error.message==='PASSWORD_IS_SHARED') throw new Error('帳號 '+row.id+' 的前台密碼需與原共用密碼不同。');
            throw new Error('無法建立帳號 '+row.id+' 的前台密碼驗證資料。');
          }
        }
      }
      if (!administrator || transaction.signal.aborted) return;
      feedback(dialogStatus,'正在發布清單…');
      const result=await githubRequest(githubFile,{
        ...requestOptions,
        method:'PUT',headers:{...headers,'Content-Type':'application/json'},
        body:JSON.stringify({message:'Update portal login menu',branch:githubBranch,sha:item.sha,
          content:encodeContent(JSON.stringify(merged,null,2)+String.fromCharCode(10))}),
      });
      if (!result?.commit?.sha) throw new Error('無法確認 GitHub 更新結果，請到儲存庫查看目前版本。');
      committed=merged;
      loadDraft();
      onPublished?.(merged);
      closePublish();
      feedback(publishResult,'已儲存至 GitHub。GitHub Pages 完成部署後，重新整理即可看到新選單。');
    } catch (error) {
      if (!transaction.signal.aborted) {
        feedback(dialogStatus,error instanceof TypeError
          ?'無法連線到 GitHub。請確認網路後重新輸入權杖。'
          : error instanceof SyntaxError?'GitHub 清單格式無法辨識。':error.message);
      }
    } finally {
      publication=null;
      confirmPublish.disabled=cancelPublish.disabled=false;
      if(administrator) updatePreview();
    }
  };

  function loadDraft(){
    draft=order(committed).map(({id,label})=>createDraftRow(id,label));
    renderRows();
  }

  return {
    setEntries(entries){
      committed=entries;
      if (administrator && panel.hidden) loadDraft();
    },
    setAdmin(enabled){
      if (enabled===administrator) return;
      administrator=enabled;
      trigger.hidden=!enabled;
      if (enabled) loadDraft();
      else {
        publication?.abort();
        closePublish();
        feedback(publishResult);
        draft=[];
        rows.replaceChildren();
        preview.replaceChildren();
        panel.hidden=true;
        trigger.setAttribute('aria-expanded','false');
      }
    },
  };
}
