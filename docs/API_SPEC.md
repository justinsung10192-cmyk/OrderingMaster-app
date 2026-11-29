# 前後端介面契約規範書（API_SPEC.md）

## 1. 通訊協定與標準回應格式

* **Base URL**：`https://<api-domain>/api/v1`
* **請求標頭（Request Headers）**：
  * `Content-Type: application/json`
  * `Authorization: Bearer <session_token>`（公開端點除外）
  * `X-Client-Timezone: Asia/Taipei`
* **標準成功回應（HTTP `200` / `201`）**：
  ```json
  {
    "ok": true,
    "data": { ... },
    "serverTime": "2026-11-29T09:16:00+08:00"
  }
  ```
* **標準錯誤回應（HTTP `400` / `401` / `403` / `404` / `409` / `422`）**：
  ```json
  {
    "ok": false,
    "error": {
      "code": "INSUFFICIENT_BALANCE",
      "message": "純儲值模式下錢包餘額不足，尚差 35 元"
    }
  }
  ```
  * 當行動端攔截到 HTTP `401`（`UNAUTHORIZED` / `SESSION_EXPIRED`）時，自動清除 `SecureStore` 憑證並導向 `/(auth)/login`。

---

## 2. 認證與多租戶入口（`/auth`）

### `GET /auth/tenants`（公開端點）
* **用途**：登入頁查詢可用學校與班級列表（或透過班級邀請碼精準定位）。
* **Query 參數**：`?q=<關鍵字或班級代碼>`
* **回應 `data`**：
  ```json
  {
    "schools": [
      {
        "id": "uuid-school",
        "schoolCode": "TNSSH",
        "schoolName": "國立臺南第二高級中學",
        "classes": [
          { "id": "uuid-class", "classCode": "201", "className": "高二忠班", "pureBalanceMode": false }
        ]
      }
    ]
  }
  ```

### `POST /auth/login`（公開端點）
* **請求 Body**：
  ```json
  {
    "schoolCode": "TNSSH",
    "classCode": "201",
    "studentNo": "05",
    "password": "lunch1234"
  }
  ```
  *(註：若為平台最高權限 `admin` 登入，`schoolCode` 與 `classCode` 可傳 `null`)*
* **回應 `data`**：
  ```json
  {
    "token": "64-char-hex-session-token",
    "expiresAt": "2026-11-29T15:16:00+08:00",
    "user": {
      "id": "uuid-user",
      "schoolId": "uuid-school",
      "classId": "uuid-class",
      "studentNo": "05",
      "studentName": "王小明",
      "role": "user",
      "mustChangePassword": true,
      "walletBalance": 250
    },
    "classConfig": {
      "className": "高二忠班",
      "pureBalanceMode": false,
      "overdueReminderHours": 24
    }
  }
  ```

### `POST /auth/setup`（需登入，首次強制設定）
* **請求 Body**：`{ "studentName": "王小明", "newPassword": "myNewPassword88" }`（密碼至少 8 字元且不可為 `lunch1234`）
* **回應 `data`**：`{ "user": { ... } }`

### `POST /auth/change-password` / `POST /auth/logout` / `POST /auth/push-token`
* `POST /auth/change-password`：`{ "oldPassword": "...", "newPassword": "..." }`（成功後撤銷其他舊裝置 Session）
* `POST /auth/push-token`：`{ "expoPushToken": "ExponentPushToken[...]", "platform": "ios" }`

---

## 3. 平台開發者最高權限端點（`/platform`，僅限 `role === 'admin'`）

| 方法與路徑 | 請求參數 / Body | 回應與功能說明 |
| :--- | :--- | :--- |
| `GET /platform/overview` | — | 回傳全平台學校數、班級數、總活躍人數、今日全平台總訂單數與總交易額。 |
| `POST /platform/schools` | `{ "schoolCode": "CKSH", "schoolName": "建國中學" }` | 建立新學校。 |
| `PATCH /platform/schools/:schoolId` | `{ "schoolName"?: string, "isActive"?: boolean }` | 更新學校名稱或停用整所學校。 |
| `POST /platform/classes` | `{ "schoolId": "uuid", "classCode": "302", "className": "高三孝班", "initialAdmin": { "studentNo": "01", "studentName": "班代" } }` | 建立新班級，並同時建立該班第一位預設密碼（`lunch1234`）之 `class_admin` 帳號。 |
| `PATCH /platform/classes/:classId` | `{ "className"?: string, "isActive"?: boolean }` | 啟用或停用指定班級。 |
| `POST /platform/users/reset-role` | `{ "userId": "uuid", "role": "class_admin" \| "user" }` | 跨班指派或重設任何使用者的班級管理權限。 |
| `POST /platform/changelogs` | `{ "version": "4.0.0", "title": "...", "notes": "..." }` | 發布全平台系統更新日誌。 |

---

## 4. 場次與訂餐端點（`/orders` & `/sessions`）

### `GET /sessions/bootstrap`（`user` / `class_admin`）
* **用途**：一次取得當前所屬班級之完整訂餐上下文（供 React Query + MMKV 持久化快取）。
* **Query 參數**：`?week=2026-W48`（選填，預設回傳上週、本週、下週之已公布場次）
* **回應 `data`**：
  ```json
  {
    "user": { "id": "uuid", "studentNo": "05", "studentName": "王小明", "role": "user", "walletBalance": 250 },
    "classConfig": { "className": "高二忠班", "pureBalanceMode": false },
    "holidays": ["2026-12-25"],
    "dutyToday": ["03", "04"],
    "sessions": [
      {
        "id": "uuid-session",
        "orderDate": "2026-11-30",
        "weekLabel": "2026-W49",
        "cutoffTime": "2026-11-30T10:00:00+08:00",
        "isOpen": true,
        "isTreat": true,
        "treatCap": 2000,
        "treatUsed": 650,
        "treatRemaining": 1350,
        "store": {
          "id": "uuid-store",
          "storeName": "五十嵐",
          "isInternalMerged": false,
          "menuItems": [
            {
              "id": "uuid-item",
              "itemName": "四季春珍波椰",
              "basePrice": 45,
              "isVegetarian": true,
              "optionsSchema": [
                { "name": "無糖", "priceDelta": 0, "required": true, "group": "甜度" },
                { "name": "微冰", "priceDelta": 0, "required": true, "group": "冰量" },
                { "name": "大杯", "priceDelta": 10, "required": true, "group": "大小" }
              ]
            }
          ]
        },
        "myOrder": null
      }
    ]
  }
  ```

### `POST /orders`（新增個人訂單，截止前有效）
* **請求 Body**：
  ```json
  {
    "sessionId": "uuid-session",
    "items": [
      {
        "menuItemId": "uuid-item",
        "qty": 1,
        "selectedOptions": [
          { "name": "無糖", "priceDelta": 0, "group": "甜度" },
          { "name": "微冰", "priceDelta": 0, "group": "冰量" },
          { "name": "大杯", "priceDelta": 10, "group": "大小" }
        ]
      }
    ],
    "note": "吸管一支",
    "useWallet": true
  }
  ```
* **回應 `data`**：
  ```json
  {
    "order": {
      "id": "uuid-order",
      "totalAmount": 55,
      "treatDiscount": 55,
      "walletPaid": 0,
      "cashPaid": 0,
      "paymentStatus": "TreatFree"
    },
    "walletBalance": 250
  }
  ```

### `PUT /orders/:orderId` & `DELETE /orders/:orderId`
* `PUT /orders/:orderId`：截止前修改訂單明細或備註（後端原子計算差額並退補儲值金與請客額度）。
* `DELETE /orders/:orderId`：截止前取消訂單（呼叫 `fn_refund_order_atomic` 全額退還儲值金與請客額度）。

### `POST /orders/admin-upsert` & `DELETE /orders/admin/:orderId`（僅限 `class_admin`）
* `POST /orders/admin-upsert`：依座號（`studentNo`，自動補零 `'5' -> '05'`）在截止後代同學補單或修改既有訂單。
* `DELETE /orders/admin/:orderId`：截止後強制取消同學訂單並自動退費。

---

## 5. 錢包帳務與現場 QR / PIN 核銷端點（`/wallet` & `/verify`）

### `GET /wallet/ledger`（`user` / `class_admin`）
* **Query 參數**：`?cursor=<ISO_TIMESTAMP>&limit=30`
* **回應 `data`**：回傳 `walletBalance`、未繳清訂單清單（`unpaidOrders`）、總欠費金額（`totalDebt`）與分頁交易流水（`transactions`）。

### `POST /verify/tokens`（學生產生 5 分鐘現場核銷憑證）
* **請求 Body**：`{ "purpose": "pickup" | "pay", "sessionId": "uuid-optional" }`
* **回應 `data`**：
  ```json
  {
    "qrPayload": "{\"v\":2,\"cid\":\"uuid-class\",\"uid\":\"uuid-user\",\"pin\":\"482910\",\"p\":\"pickup\",\"exp\":1795915260}",
    "pin": "482910",
    "expiresAt": "2026-11-29T09:21:00+08:00"
  }
  ```

### `POST /verify/resolve`（`class_admin` 三合一現場查詢核銷）
* **請求 Body**（三擇一傳入）：
  ```json
  {
    "mode": "qr" | "pin" | "seat",
    "qrPayload": "...",
    "pin": "482910",
    "studentNo": "05",
    "date": "2026-11-29"
  }
  ```
* **回應 `data`**：
  ```json
  {
    "student": { "id": "uuid-user", "studentNo": "05", "studentName": "王小明", "walletBalance": 120 },
    "totalUnpaid": 85,
    "todayOrders": [ ... ],
    "unpaidOrders": [ ... ]
  }
  ```

### `class_admin` 帳務與取餐執行端點
| 方法與路徑 | 請求 Body | 原子 RPC 行為與回應 |
| :--- | :--- | :--- |
| `POST /wallet/topup` | `{ "userId": "uuid", "amount": 500, "memo": "現金儲值" }` | 呼叫 `fn_topup_atomic`，優先依 `created_at ASC` 沖銷該生所有欠費訂單，剩餘入帳錢包，回傳最新 `walletBalance` 與 `offsetOrders`。 |
| `POST /wallet/settle-cash` | `{ "userId": "uuid", "orderIds": ["uuid1", "uuid2"] }` | 呼叫 `fn_settle_cash_atomic` 結清指定訂單（或整週欠費）。 |
| `POST /wallet/partial-pay` | `{ "orderId": "uuid", "amount": 50 }` | 呼叫 `fn_partial_pay_atomic` 登錄單筆部分現金繳費。 |
| `POST /wallet/manual-adjust` | `{ "userId": "uuid", "delta": -20, "reason": "補扣加點差額" }` | 呼叫 `fn_manual_balance_atomic` 手動調整餘額。 |
| `POST /orders/:orderId/pickup` | `{ "pickedUp": true }` | 標記已取餐並發送 Expo Push 通知該學生。 |

### 同儕自訂欠費端點（`/wallet/debts`）
* `GET /wallet/debts`：取得本人為債權人（`receivables`）或債務人（`payables`）之清單。
* `POST /wallet/debts`：`{ "debtorStudentNo": "12", "amount": 60, "reason": "代墊飲料" }`
* `PATCH /wallet/debts/:debtId/settle` 與 `DELETE /wallet/debts/:debtId`：僅限 `creditor_id` 本人操作。

---

## 6. 班級管理、菜單 AI 辨識與協作端點（`class_admin` & `user`）

### 6.1 儀表板與週排程（`class_admin`）
* `GET /admin/dashboard?date=2026-11-29`：回傳當日訂單總數、總金額、未繳總額、已取餐數、分場次品項加總統計、未取餐名單、全班欠費排行與當日值日生（`dutyStudents`）。
* `GET /admin/schedule?week=2026-W49`：取得整週排程、放假日與固定店家規則。
* `POST /admin/sessions` / `PATCH /admin/sessions/:id` / `DELETE /admin/sessions/:id`：建立/更新場次（含 `isTreat`, `treatCap`）或刪除場次並自動全額退款。
* `POST /admin/schedule/publish-week`：`{ "weekLabel": "2026-W49" }` 一鍵公布整週草稿場次並發送全班推播。
* `POST /admin/schedule/bulk-cutoff`：`{ "weekLabel": "2026-W49", "cutoffTime": "10:00" }` 統一設定整週各日截止時間。
* `POST /admin/holidays` / `DELETE /admin/holidays/:date`：新增或移除班級放假日。
* `POST /admin/recurring` / `DELETE /admin/recurring/:id`：設定每日固定店家（立即展開未來 14 天場次）或清除並退還未來場次訂單。
* `PUT /admin/duty/:date` / `DELETE /admin/duty/:date`：手動指定或還原當日值日生。

### 6.2 店家菜單與 AI 多模態辨識（`class_admin`）
* `GET /menu/catalog`：取得本班所有常駐店家與品項樹。
* `POST /menu/stores` / `PATCH /menu/stores/:id` / `DELETE /menu/stores/:id`：店家 CRUD。
* `POST /menu/items/batch` / `PATCH /menu/items/:id` / `DELETE /menu/items/:id`：批次匯入（支援自動整併大/小份變體與補全飲料甜度冰量）或單品編輯。
* `GET /menu/daily?month=2026-11` / `POST /menu/daily/import` / `DELETE /menu/daily`：每日內訂多廠商月菜單管理。
* `POST /ai/recognize-menu`：`{ "imageBase64": "...", "mimeType": "image/jpeg", "mode": "single_store" | "monthly_internal" }`（Gemini 降級鏈 + OpenAI 備援，回傳結構化菜單陣列供前端預覽確認後批次寫入）。
* `POST /ai/recognize-calendar`：`{ "imageBase64": "...", "mimeType": "image/jpeg" }`（辨識班級聯絡簿/考試通知單事件）。

### 6.3 投票、請假、推薦、行事曆與成員治理
* `GET /social/votes?week=2026-W49` / `POST /social/votes` / `DELETE /social/votes/:storeId`：下週店家投票（每人每週上限 3 票）。
* `GET /social/leaves` / `POST /social/leaves`（當天須於 `09:00 UTC+8` 前送出）/ `PATCH /social/leaves/:id`（`class_admin` 核准時原子取消當日所有訂單並退費）。
* `GET /social/recommendations` / `POST /social/recommendations` / `DELETE /social/recommendations/:id`：推薦店家牆。
* `GET /social/calendar?month=2026-11` / `POST /social/calendar` / `PATCH /social/calendar/:id` / `DELETE /social/calendar/:id`：班級行事曆與異動日誌（`GET /social/calendar/logs`）。
* `GET /class/members` / `POST /class/members` / `PATCH /class/members/:id` / `DELETE /class/members/:id`（`class_admin` 成員管理，強制驗證本班至少保留 1 位啟用中 `class_admin`）。
* `POST /class/broadcast`：`{ "title": "...", "body": "..." }`（`class_admin` 發送全班推播）。
* `GET /class/backup` / `POST /class/restore` / `POST /class/reset`（`class_admin` 班級 JSON 備份還原與雙重確認重置）。