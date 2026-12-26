(() => {
  'use strict';
  const options = document.currentScript.dataset;
  const form = document.getElementById('loginForm');
  const mount = document.getElementById('individualAccounts');
  if (!form && !mount) return;

  const panel = document.createElement('section');
  panel.className = 'individual-accounts';
  panel.innerHTML = `
    <h2>個別帳號登入</h2>
    <p>請選擇自己的帳號，密碼在管理系統輸入。</p>
    <div class="individual-accounts-links"></div>
    <p class="individual-accounts-status" role="status" hidden></p>`;
  if (mount) mount.append(panel);
  else form.after(panel);

  const links = panel.querySelector('.individual-accounts-links');
  const status = panel.querySelector('.individual-accounts-status');
  let entry;
  try {
    const configuredOrigin = options.managementOrigin || (location.protocol === 'file:' ? 'http://127.0.0.1:3000' : '');
    const url = new URL(configuredOrigin);
    const loopback = ['127.0.0.1','localhost','[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || (url.protocol === 'http:' && loopback)) &&
        !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      entry = new URL('/index.html',url);
    }
  } catch {}

  for (const [id,label] of [['1','一般使用者一'],['2','一般使用者二']]) {
    const link = document.createElement(entry ? 'a' : 'span');
    link.textContent = label;
    if (entry) {
      const target = new URL(entry);
      target.hash = 'account-login='+id;
      link.href = target.href;
    } else {
      link.setAttribute('aria-disabled','true');
    }
    links.append(link);
  }
  if (!entry || entry.protocol === 'http:') {
    status.hidden = false;
    status.textContent = entry
      ? '此連結供管理伺服器所在電腦使用。其他電腦需要 HTTPS 管理站網址。'
      : '個別帳號連結尚未啟用。請設定 HTTPS 管理站網址，或在伺服器本機使用本機預覽。';
  }
})();
