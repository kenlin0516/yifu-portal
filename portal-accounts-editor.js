'use strict';

function initPortalAccountsEditor(initial){
  const $=id=>document.getElementById(id);
  const trigger=$('managePortalAccounts'), panel=$('portalAccountsEditor'), rows=$('portalAccountRows');
  const preview=$('portalAccountsPreview'), message=$('portalAccountsError'), download=$('downloadPortalAccounts');
  const adminLabel='管理員';
  const order=entries=>entries.slice().sort((a,b)=>Number(a.id)-Number(b.id));
  let committed=initial;
  let draft=[];
  let administrator=false;

  function validate(){
    const ids=new Set(), labels=new Set([adminLabel]);
    const entries=[];
    for (const row of draft) {
      const id=row.id.trim(), label=row.label.trim();
      const normalizedLabel=label.normalize('NFKC').toLocaleLowerCase('zh-TW');
      if (!/^[1-9][0-9]{0,14}$/.test(id)) return {error:'帳號編號須為 1 至 15 位數字，開頭不可為 0。'};
      if (!label || label.length>48) return {error:'請填寫 1 至 48 字的顯示名稱。'};
      if (ids.has(id)) return {error:'帳號編號 '+id+' 重複。'};
      if (labels.has(normalizedLabel)) return {error:'顯示名稱「'+label+'」已使用。'};
      ids.add(id);
      labels.add(normalizedLabel);
      entries.push({id,label});
    }
    return {entries:order(entries)};
  }

  function updatePreview(){
    const {entries,error}=validate();
    message.textContent=error || '';
    message.hidden=!error;
    download.disabled=Boolean(error);
    preview.replaceChildren();
    if (error) return;
    if (!entries.length) {
      const item=document.createElement('li');
      item.textContent='清單中沒有一般使用者。';
      preview.append(item);
    }
    for (const {id,label} of entries) {
      const item=document.createElement('li');
      item.textContent=label+'（'+id+'）';
      preview.append(item);
    }
  }

  function renderRows(){
    rows.replaceChildren();
    draft.forEach((row,index)=>{
      const group=document.createElement('div');
      group.className='accounts-editor-row';
      for(const [field,labelText,maxLength] of [['id','帳號編號',15],['label','顯示名稱',48]]){
        const label=document.createElement('label');
        label.textContent=labelText;
        const input=document.createElement('input');
        input.type='text';
        input.maxLength=maxLength;
        input.value=row[field];
        input.name=field;
        input.setAttribute('aria-label','第 '+(index+1)+' 筆'+labelText);
        if (field==='id') input.inputMode='numeric';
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
    draft.push({id:'',label:''});
    renderRows();
    rows.lastElementChild.querySelector('input').focus();
  };

  download.onclick=()=>{
    if (!administrator) return;
    const {entries}=validate();
    if (!entries) return;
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

  function loadDraft(){
    draft=order(committed).map(({id,label})=>({id,label}));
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
        draft=[];
        rows.replaceChildren();
        preview.replaceChildren();
        panel.hidden=true;
        trigger.setAttribute('aria-expanded','false');
      }
    },
  };
}
