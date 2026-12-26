# 益福汽車｜入口選單自動發布

## 一次安裝

1. 管理電腦使用專案內新版 server.js、management/settings.html 與 management/management-settings.js，將原 Windows 排程切換到新版。資料檔、舊入口網址與既有 SSO 續用。舊版核准的入口帳號仍可使用。
2. 解壓此 ZIP，把根目錄的檔案上傳到 kenlin0516/yifu-portal 的 main 分支根目錄。若儲存庫已經有 portal-accounts.json，保留 GitHub 上最新的那份，不以 ZIP 裡的檔案覆蓋。
3. 在 GitHub 建立短效的細粒度存取權杖。只選取 yifu-portal 儲存庫，在 Repository permissions 將 Contents 設為 Read and write。實際發布由 GitHub 檢查權杖與分支權限。權杖須由管理員本人保管，勿放在儲存庫或傳到聊天室。

## 加入帳號並發布

1. 在管理站「系統設定 → 使用者管理」建立數字一般帳號，例如 3。建立時勾選「允許使用外部入口的共用密碼登入此帳號」。
2. 在原 GitHub Pages 網址以管理員登入，開啟「管理登入身分」，加入同一個編號和公開名稱。
3. 點「儲存並發布」，在本站的遮罩欄位輸入 GitHub 權杖並確認。發布只修改 main 根目錄的 portal-accounts.json。待 GitHub Pages 重新部署後，刷新入口即可看到選項。

權杖只用於本次 GitHub HTTPS API 呼叫，欄位在確認後立即清空。入口不保存權杖，也不會自動建立或變更管理站帳號。若 GitHub 清單已有其他變更，頁面會停止發布。可先下載草稿，等 Pages 顯示新版後再重做編輯。

## 共用登入的限制

知道一般使用者共用密碼的人，可以選擇已開放的普通帳號。操作紀錄會顯示所選帳號，無法證明是誰操作。從公開選單移除一個選項只影響顯示；正式帳號及共用入口資格由主站掌控。

## 此次修正

已安裝自動發布版時，只需替換 GitHub Pages 根目錄的 index.html、portal-accounts-editor.js 與 portal-accounts-editor.css。保留 GitHub 現有的 portal-accounts.json。

目前帳號為 1、2 時，按「新增身分」會帶入可立即修改的 3 與「一般使用者三」，並選取編號欄。選單編輯欄與登入欄分開，減少瀏覽器把登入名稱帶入的情況。
