/*
 * 一致性校验：前端实现 vs 原后端实现（Node crypto 作基准）
 * 运行：node tools/parity-check.mjs
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '..', 'assets');
const ctx = vm.createContext({ console });
ctx.globalThis = ctx;

for (const f of ['md5.js', 'skyworth.js']) {
    const code = readFileSync(join(assets, f), 'utf8');
    vm.runInContext(code, ctx, { filename: f });
}
const MD5 = ctx.MD5;
const SK = ctx.SkyworthADB;

/* ---------- 原后端实现（api/calculate.js 的逐字复制，作为基准） ---------- */
function backendCalculateNumber(md5Str) {
    if (!md5Str || md5Str.length < 32) return 0;
    const beforeStr = md5Str.substring(0, 16);
    const afterStr = md5Str.substring(16, 32);
    let beforeNum = 0;
    for (let i = 0; i < beforeStr.length; i++) {
        const val = beforeStr[i].charCodeAt(0) - 48;
        beforeNum += parseInt(val, 10);
    }
    let afterNum = 0;
    for (let i = 0; i < afterStr.length; i++) {
        const val = afterStr[i].charCodeAt(0) - 48;
        afterNum += parseInt(val, 10);
    }
    return beforeNum * afterNum;
}
function backendCalculatePassword(mac, random) {
    const normalizedMac = String(mac || '').trim();
    const normalizedRandom = String(random || '').trim();
    const source = `JSCMCC_SKYWORTH${normalizedMac}${normalizedRandom}tianhuaxin@skyworth.com`;
    const md5Hash = createHash('md5').update(source).digest('hex');
    return backendCalculateNumber(md5Hash);
}

/* ---------------------------- 用例 ---------------------------- */
let pass = 0;
let fail = 0;

function check(label, actual, expected) {
    if (String(actual) === String(expected)) {
        pass++;
    } else {
        fail++;
        console.log(`  ✗ ${label}\n    实际: ${actual}\n    期望: ${expected}`);
    }
}

// 1) MD5 与 Node crypto 对齐（含中文、emoji、空串、长串）
const md5Cases = [
    '',
    'abc',
    'JSCMCC_SKYWORTH1A:2B:3C:4D:5E:6F123456tianhuaxin@skyworth.com',
    '中文测试',
    '😀 emoji 组合 👨‍👩‍👧',
    'a'.repeat(55),
    'a'.repeat(56),
    'a'.repeat(64),
    'a'.repeat(1000),
    '\u0000\u0001\u00ff'
];
for (const c of md5Cases) {
    check(`MD5("${c.slice(0, 24)}")`, MD5(c), createHash('md5').update(c, 'utf8').digest('hex'));
}

// 2) 密码算法逐位对齐（随机 3000 组 + 边界用例）
const fixed = [
    ['1A:2B:3C:4D:5E:6F', '123456'],
    ['1a2b3c4d5e6f', '0'],
    ['  AA:BB:CC:DD:EE:FF  ', ' 888888 '],
    ['00:00:00:00:00:00', '000000'],
    ['FF:FF:FF:FF:FF:FF', '999999'],
    ['中文MAC', '中文随机码']
];
const alphabet = '0123456789abcdefABCDEF:-xyz随机码 ';
const randomCases = [];
for (let i = 0; i < 3000; i++) {
    const mk = (n) => Array.from({ length: n }, () => alphabet[(Math.random() * alphabet.length) | 0]).join('');
    randomCases.push([mk(1 + ((Math.random() * 18) | 0)), mk(1 + ((Math.random() * 12) | 0))]);
}
for (const [mac, random] of fixed.concat(randomCases)) {
    check(
        `密码(${JSON.stringify(mac)}, ${JSON.stringify(random)})`,
        SK.calculatePassword(mac, random),
        backendCalculatePassword(mac, random)
    );
}

// 3) explain 中间量自洽
const exp = SK.explain('1A:2B:3C:4D:5E:6F', '123456');
check('explain.source', exp.source, `JSCMCC_SKYWORTH1A:2B:3C:4D:5E:6F123456tianhuaxin@skyworth.com`);
check('explain.md5', exp.md5, createHash('md5').update(exp.source, 'utf8').digest('hex'));
check('explain.result = A × B', exp.result, exp.beforeSum * exp.afterSum);

// 4) 结果取值范围（用于前端展示约束）
console.log(`\n示例：MAC=1A:2B:3C:4D:5E:6F  随机码=123456`);
console.log(`  md5     = ${exp.md5}`);
console.log(`  A=${exp.beforeSum}  B=${exp.afterSum}  密码=${exp.result}`);
console.log(`\n通过 ${pass} / 失败 ${fail}`);
process.exit(fail === 0 ? 0 : 1);
