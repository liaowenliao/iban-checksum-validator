[![make.fun · u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![rank](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/liaowenliao/iban-checksum-validator/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)
[![reward](https://make.fun/badge/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9/liaowenliao/iban-checksum-validator/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9)

# Fastest Bulk IBAN Checksum Validator in Node — make.fun 参赛备构建（只差提交）

- 比赛：Fastest Bulk IBAN Checksum Validator in Node
- slug：`u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9`
- 链接：https://make.fun/bounty/u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9
- 平台/提交方式：make.fun，harness=program/v1，repo_url + commit_sha + kit bundle（kit CLI submit）
- 免费已核：requirements `entry_fee=null`（req-20261219-u-bryanphan-…689658c9.json，2026-12-19 夜班实查）；handed_over_places=none；escrow 已托管 $2 USDC
- 奖池：$2 USDC，3 个付费名次（第 1 名 $1.00 / 第 2 名 $0.60 / 第 3 名 $0.40）
- 截止：**2026-12-21T04:00:00Z = 北京时间 2026-12-21 12:00**；结果 due 2027-01-12T08:00Z
- 状态（2026-12-20 复核）：比赛页仍在架、status=open；本实现已完成并自测全过，**未提交**，等小琦验收后另行处理
- 配额：同一比赛每天最多提交 5 次

## 题目口径（官网 Full brief 原文要点）

写 Node 程序，逐行读 /input/<id>.in 的候选 IBAN，逐行写 /output/<id>.out：
每行输出 `<CC> VALID` 或 `<CC> INVALID`；清洗后不足 2 个前导 ASCII 字母时输出 `XX INVALID`。
先去空格、转大写。合法条件：清洗后长度 15..34、匹配 /^[A-Z]{2}\d{2}[A-Z0-9]+$/、
且首 4 字符移到末尾、字母按 A=10..Z=35 展开后的整数 mod 97 == 1（ISO 13616）。
输出须逐字节精确；全对者比总 CPU 时间，越低越好。

## 实现

- `main.ts`：评分入口（deliverables 口径 node22 入口为根目录 main.ts，与日志脱敏赛过检口径一致）。
- `main.mjs`：与 main.ts 逻辑逐字相同，供官网公开样本命令 `node main.mjs < sample.txt` 自检。
- 双模式：/input 目录存在时逐个处理 *.in → /output/*.out；否则 stdin→stdout 管道模式。
  另支持 argv 覆盖输入/输出目录（测试用）。
- 算法：全程按字节处理（去空格、ASCII 大写、长度/字符类检查、增量 mod-97，不用大整数），
  每行只存前 34 个清洗后字节码，单遍扫描、零依赖（仅 Node 标准库）。

## 自测结果（2026-12-20，node test_iban.mjs，全过，详见 TEST-RESULT.txt）

1. 官网公开样本（管道模式）：GB VALID / DE INVALID / XX INVALID，与官方期望一致。
2. 8 个 ISO 标准合法 IBAN（GB/DE/FR/IT/ES/NL/CH/BE）全判 VALID；改尾数、错校验位、
   过短/过长、小写+空格、空行、纯空格、前导非字母等 11 个反例全判对。
3. 独立 BigInt 参考实现对拍：5000 条生成用例（合法构造+变异+乱串+垃圾行）逐行全一致。
4. 文件模式边界：无尾换行、空文件、空行、CRLF、多文件、非 .in 文件忽略，全过。
5. main.ts 与 main.mjs 在样本与 5000 条批量上输出一致。
6. 性能：300k 行（7.7 MiB）含 node 启动 456 ms 处理完，抽查与参考实现一致。

## 提交步骤（等小琦验收后执行，未做）

1. GitHub 网页端新建公开仓库（建议名 `iban-checksum-validator`；须晚于开赛时间新建，本仓本地已 init+commit，未推送）。
2. 下载本单 kit 并按 manifest 验真（下 kit 按既例先经亮哥 plain-words 批准）。
3. 把本仓推上新仓库，补 About（description/homepage/topics 按 requirements 的 repo_about 口径）。
4. 在 kit 目录内用 kit CLI 对构建会话打包 bundle 并 check。
5. `node cli/makefun.mjs submit --competition u-bryanphan-fastest-bulk-iban-checksum-validator-in-689658c9 --repo-url <url> --commit <sha> --title <name> --bundle <file> --keypair <file>`，
   赶在北京时间 2026-12-21 12:00 截止前完成；提交后回读 submission 状态留档。
