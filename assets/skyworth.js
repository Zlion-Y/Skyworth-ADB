/*
 * 创维 ADB 动态密码算法 —— 纯前端实现
 * ---------------------------------------------------------------
 * 本文件是原后端 `api/calculate.js` 的等价迁移，仅依赖 MD5。
 * 公式与数据流保持逐字一致，任何一处改动都会导致算出的密码不同：
 *
 *   待加密串 = "JSCMCC_SKYWORTH" + MAC + 随机码 + "tianhuaxin@skyworth.com"
 *   MD5(待加密串) -> 32 位小写 hex
 *   前 16 位逐字符求和得 A，后 16 位逐字符求和得 B
 *   动态密码 = A × B
 *
 * 注意：求和用的是 (charCode - 48) 而不是"十六进制数值"，
 * 即字母 a~f 按 49~54 参与计算。这是原实现的既有行为，
 * 属于对端设备校验口径的一部分，不能"修正"。
 */
(function (root, factory) {
    'use strict';
    var api = factory(root);
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.SkyworthADB = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
    'use strict';

    var SALT_PREFIX = 'JSCMCC_SKYWORTH';
    var SALT_SUFFIX = 'tianhuaxin@skyworth.com';
    var ASCII_ZERO = 48; // '0'

    function md5(input) {
        if (typeof root.MD5 !== 'function') {
            throw new Error('MD5 未加载：请先引入 assets/md5.js');
        }
        return root.MD5(input);
    }

    /** 仅做首尾空白裁剪，与原后端 `String(x || '').trim()` 一致 */
    function normalize(value) {
        if (value === null || value === undefined || value === '') {
            return '';
        }
        return String(value).trim();
    }

    /** 拼接待加密串 */
    function buildSource(mac, random) {
        return SALT_PREFIX + normalize(mac) + normalize(random) + SALT_SUFFIX;
    }

    /** 与后端 calculateNumber 中的循环等价：sum(charCode - 48) */
    function sumAsciiWeights(segment) {
        var total = 0;
        for (var i = 0; i < segment.length; i++) {
            total += segment.charCodeAt(i) - ASCII_ZERO;
        }
        return total;
    }

    /**
     * 由 32 位 md5 串算出密码。
     * 与原实现一致：长度不足 32 时返回 0（实际上不会发生）。
     */
    function calculateNumber(md5Hex) {
        if (!md5Hex || md5Hex.length < 32) {
            return 0;
        }
        var beforeSum = sumAsciiWeights(md5Hex.substring(0, 16));
        var afterSum = sumAsciiWeights(md5Hex.substring(16, 32));
        return beforeSum * afterSum;
    }

    /**
     * 完整计算，返回中间量便于界面上"查看计算过程"以及出错时排查。
     */
    function explain(mac, random) {
        var source = buildSource(mac, random);
        var hash = md5(source);
        var beforeSum = sumAsciiWeights(hash.substring(0, 16));
        var afterSum = sumAsciiWeights(hash.substring(16, 32));

        return {
            mac: normalize(mac),
            random: normalize(random),
            source: source,
            md5: hash,
            beforeSum: beforeSum,
            afterSum: afterSum,
            result: beforeSum * afterSum
        };
    }

    function calculatePassword(mac, random) {
        return explain(mac, random).result;
    }

    return {
        SALT_PREFIX: SALT_PREFIX,
        SALT_SUFFIX: SALT_SUFFIX,
        normalize: normalize,
        buildSource: buildSource,
        calculateNumber: calculateNumber,
        calculatePassword: calculatePassword,
        explain: explain
    };
});
