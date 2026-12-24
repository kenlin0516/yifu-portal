# SSO
入口連往原有管理伺服器的 /sso/consume，JWT 及 redirect=/ 參數維持相容。
管理伺服器原有 HMAC 密鑰不變。
安全改善應同步調整後端，避免前端保存簽章密鑰及 HTTP 傳輸。
