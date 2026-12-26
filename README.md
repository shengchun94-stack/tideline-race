# 潮線狂飆

在瀏覽器裡玩的 3D 賽車遊戲（電腦鍵盤操作）。三張地圖：潮港環線、霧鳴嶺、白鹽灘；五台車：蒼鰭、赤潮、白浪、驟雨、回瀾。

## 在自己的電腦執行

需要一個簡單的網頁伺服器，直接點開 `index.html` 不會動。在這個資料夾執行下面的指令，再用瀏覽器打開 http://localhost:8000 ：

```bash
python3 -m http.server 8000
```

## 連線對決

兩台電腦打開同一個遊戲，一台按「開房間」，另一台輸入房號，不用登入。兩個瀏覽器會直接互連，只有配對時會用到 PeerJS 的免費公開配對服務。

## 紀錄

每張圖的前五快紀錄存在瀏覽器裡，關掉也會留著，換一台電腦就看不到。（放在 Claude 上的版本會存到 Claude 帳號。）

## 全服排行榜

潮港環線（暴風圈）、霧鳴嶺、白鹽灘各列出所有玩家的前十名。跑完排進前十會自動登榜，第一次會請玩家輸入名字，之後由瀏覽器記住。資料放在 Google Cloud Firestore（免費方案），規則見 `firestore.rules`：只能新增，不能修改或刪除。成績由瀏覽器送出，無法完全防止作假。

## 檔案

- `index.html`、`style.css`：畫面與介面
- `js/`：遊戲程式（`vehicle.js` 車輛與駕駛、`track.js` 賽道、`director.js` 演出、`duel.js` 連線對決、`direct.js` 兩台瀏覽器直接互連）
- `lib/`：three.js（MIT 授權，見 `lib/three-LICENSE.txt`）、PeerJS（MIT 授權，見 `lib/peerjs-LICENSE.txt`）
