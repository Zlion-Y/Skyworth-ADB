# 创维 ADB 动态密码计算器

输入电视端显示的 MAC 地址与随机码，计算出开启 ADB 所需的动态密码。

算法来源：[wiver53/skyworth-ADB-](https://github.com/wiver53/skyworth-ADB-)

在线使用：<https://skyworth-adb.zlion.top>

> **v2 变更**：计算逻辑已从后端 Serverless 接口整体迁回浏览器执行。
> 页面不再发起任何网络请求，可离线使用，也可直接双击 `index.html` 打开。

## 免责声明

- 本项目为**个人开源工具**，与创维集团及相关电视厂商**无任何关联**，未获其授权、认可或技术支持。文中涉及的商标、产品名称归各自所有者。
- 算法来自公开资料的整理与复现，**仅供设备所有者对自有设备进行调试、维护与学习研究**。
- 开启 ADB 会授予较高系统权限，可能导致数据丢失、系统异常、OTA 失败或**保修失效**；请自行评估风险并提前备份，操作后果自负。
- 请勿将本工具用于未经授权的设备访问或任何违法用途。
- 因使用或无法使用本工具而产生的任何直接或间接损失，作者不承担任何责任。
- 计算结果在浏览器本地生成，页面不收集、不上传 MAC 与随机码。

---

## 目录结构

```
.
├── index.html              # 页面结构与全部样式（Design Tokens 在 :root）
├── assets/
│   ├── md5.js              # 纯 JS 的 MD5（RFC 1321），替代 Node crypto
│   ├── skyworth.js         # 业务算法：拼串 -> MD5 -> 分段求和（纯函数，无 DOM 依赖）
│   └── app.js              # 交互层：校验、渲染、复制、Toast
├── tools/
│   └── parity-check.mjs    # 一致性回归脚本：前端结果 vs Node crypto
└── README.md
```

## 算法（不要随意"修正"）

```
待加密串 = "JSCMCC_SKYWORTH" + <MAC> + <随机码> + "tianhuaxin@skyworth.com"
MD5(待加密串)                       -> 32 位小写 hex
A = 前 16 位逐字符求和(charCode - 48)
B = 后 16 位逐字符求和(charCode - 48)
动态密码 = A × B
```

三个必须与旧实现保持一致的细节：

1. **求和用的是 `charCode - 48`，不是十六进制数值。** 字母 `a`~`f` 按 49~54 参与累加。
2. **MAC 与随机码只做首尾 `trim()`**，不转大写、不去冒号、不补零。输入串里多一个空格，结果就不同。
3. `MD5` 取小写 hex，长度不足 32 位时返回 0（旧实现的兜底分支，实际不会触发）。

## 数据流转

### 改造前（v1，依赖后端）

```
[浏览器]
  input#mac / input#random
    -> fetch POST /api/calculate  { mac, random }
         |
         v
[Vercel Serverless]  api/calculate.js
    body 解析 -> 校验空值(400) -> calculatePassword()
      -> crypto.createHash('md5') -> calculateNumber() -> A*B
    -> 200 { result }  /  400 { error }  /  405 { error }
         |
         v
[浏览器]
  渲染 resultValue；失败时 alert()
```

### 改造后（v2，全前端）

```
[浏览器]
  input#mac / input#random
    -> trim()
    -> SkyworthADB.explain(mac, random)          // assets/skyworth.js
         buildSource()  拼 salt + mac + random + salt
         MD5(source)    assets/md5.js
         前 16 位 / 后 16 位求和 -> A * B
         return { source, md5, beforeSum, afterSum, result }
    -> 渲染 #resultValue / #traceSource / #traceMd5 / #traceSum
    -> copyBtn 启用（结果被改动后自动标记过期并禁用）
```

网络请求数：由 **1 次 POST** 降为 **0 次**（页面仅保留 Vercel Analytics 脚本，与计算无关，可删）。

## 接口变更

| 接口 | 状态 | 说明 |
| --- | --- | --- |
| `POST /api/calculate` | **已下线（文件已删除）** | 逻辑迁至 `assets/skyworth.js`；如需恢复，可从 git 历史中取回 `api/calculate.js` |

字段契约（供历史调用方核对，现已无服务端实现）：

| 方向 | 字段 | 类型 | 说明 |
| --- | --- | --- | --- |
| 请求 | `mac` | string | 必填，仅 trim |
| 请求 | `random` | string | 必填，仅 trim |
| 响应 200 | `result` | number | A × B，最大约 746,496，远小于 `Number.MAX_SAFE_INTEGER` |
| 响应 400 | `error` | string | `缺少 MAC 地址或随机码` |
| 响应 405 | `error` | string | `Method not allowed` |

因为算法是纯函数、无状态、无密钥，放前端不构成任何安全风险（服务端版本同样没有鉴权）。

## 本地运行

无需构建、无需安装依赖：

- 直接双击 `index.html`，或用任意静态服务器托管整个目录。
- 部署到 Vercel / 任意静态托管时，**不再需要 Node runtime 或 Functions**，构建命令和输出目录留空即可。

## 一致性校验

```bash
node tools/parity-check.mjs
```

脚本会加载 `assets/*.js`，并与 `crypto.createHash('md5')` 及旧后端的 `calculateNumber` **逐字复制版**对比：

- MD5：空串、纯 ASCII、中文、emoji 组合、55/56/64/1000 字符边界、控制字符
- 密码：6 组固定边界用例 + 3000 组随机用例（含大小写十六进制、冒号、中文、空格）

当前结果：**3019 / 3019 通过**。示例：`1A:2B:3C:4D:5E:6F` + `123456` → `116032`。

## 界面改动（v2）

- **布局**：品牌区 + 卡片（表单 / 结果两段式）；输入区在 ≥620px 时双列，窄屏单列。
- **样式**：统一 Design Tokens（颜色、圆角、阴影、缓动），浅色/深色双主题（跟随 `prefers-color-scheme`），结果数字用等宽字体 + 渐变字。
- **交互反馈**：`alert()` 全部替换为内联字段错误 + 底部 Toast；新增复制按钮（Clipboard API + `execCommand` 兜底）、清空、`Ctrl/⌘ + Enter` 计算、结果改动后自动标记"已过期"并禁用复制、可折叠的"查看计算过程"。
- **响应式**：320 / 375 / 414 / 768 / 1024 / 1440 六档实测无横向溢出；移动端主按钮全宽、次要操作降级为文字按钮；适配 `safe-area-inset`；`prefers-reduced-motion` 下关闭动画。
- **可访问性**：`label for` 绑定、`aria-live` 播报结果、`aria-invalid` 标记错误、`focus-visible` 焦点环、输入框 16px 字号避免 iOS 自动缩放。
