/*
 * 极简 MD5（RFC 1321）浏览器实现
 * ---------------------------------------------------------------
 * 迁移自原后端 `api/calculate.js` 中 Node 的 crypto.createHash('md5')。
 * 无任何外部依赖，离线可用，file:// 直接打开也能跑。
 * 仅支持 UTF-8 输入，输出 32 位小写十六进制字符串，与被替换的
 * Node 实现 digest('hex') 完全一致。
 */
(function (root, factory) {
    'use strict';
    var api = factory();
    if (typeof module === 'object' && module.exports) {
        module.exports = api;
    }
    root.MD5 = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    // 每轮左移位数
    var S = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];

    // K[i] = floor(abs(sin(i + 1)) * 2^32)
    var K = new Int32Array(64);
    for (var i = 0; i < 64; i++) {
        K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) | 0;
    }

    function toUtf8Bytes(str) {
        var bytes = [];
        for (var i = 0; i < str.length; i++) {
            var code = str.charCodeAt(i);
            if (code < 0x80) {
                bytes.push(code);
            } else if (code < 0x800) {
                bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
            } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
                var next = str.charCodeAt(i + 1);
                if (next >= 0xdc00 && next <= 0xdfff) {
                    var cp = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
                    bytes.push(
                        0xf0 | (cp >> 18),
                        0x80 | ((cp >> 12) & 0x3f),
                        0x80 | ((cp >> 6) & 0x3f),
                        0x80 | (cp & 0x3f)
                    );
                    i++;
                } else {
                    // 孤立代理项，按 U+FFFD 处理（与 TextEncoder 行为一致）
                    bytes.push(0xef, 0xbf, 0xbd);
                }
            } else if (code >= 0xdc00 && code <= 0xdfff) {
                bytes.push(0xef, 0xbf, 0xbd);
            } else {
                bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
            }
        }
        return bytes;
    }

    var HEX = '0123456789abcdef';

    function wordToHexLe(word) {
        var out = '';
        for (var j = 0; j < 4; j++) {
            var byte = (word >>> (j * 8)) & 0xff;
            out += HEX[(byte >>> 4) & 0x0f] + HEX[byte & 0x0f];
        }
        return out;
    }

    function md5(input) {
        var bytes = toUtf8Bytes(String(input == null ? '' : input));
        var byteLen = bytes.length;

        // 填充后的总字数（32 位）：(len + 8) 向上取整到 64 字节块
        var blockCount = ((byteLen + 8) >>> 6) + 1;
        var words = new Int32Array(blockCount * 16);

        for (var i = 0; i < byteLen; i++) {
            words[i >> 2] |= (bytes[i] & 0xff) << ((i & 3) * 8);
        }
        // 追加 0x80
        words[byteLen >> 2] |= 0x80 << ((byteLen & 3) * 8);
        // 追加 64 位小端长度（bit）
        var bitLenLow = (byteLen * 8) | 0;
        var bitLenHigh = Math.floor(byteLen / 0x20000000) | 0;
        words[blockCount * 16 - 2] = bitLenLow;
        words[blockCount * 16 - 1] = bitLenHigh;

        var a0 = 0x67452301;
        var b0 = 0xefcdab89 | 0;
        var c0 = 0x98badcfe | 0;
        var d0 = 0x10325476;

        for (var blk = 0; blk < blockCount; blk++) {
            var offset = blk * 16;
            var A = a0;
            var B = b0;
            var C = c0;
            var D = d0;
            var F, g;

            for (var r = 0; r < 64; r++) {
                if (r < 16) {
                    F = (B & C) | (~B & D);
                    g = r;
                } else if (r < 32) {
                    F = (D & B) | (~D & C);
                    g = (5 * r + 1) & 15;
                } else if (r < 48) {
                    F = B ^ C ^ D;
                    g = (3 * r + 5) & 15;
                } else {
                    F = C ^ (B | ~D);
                    g = (7 * r) & 15;
                }

                F = (F + A + K[r] + words[offset + g]) | 0;
                A = D;
                D = C;
                C = B;
                B = (B + ((F << S[r]) | (F >>> (32 - S[r])))) | 0;
            }

            a0 = (a0 + A) | 0;
            b0 = (b0 + B) | 0;
            c0 = (c0 + C) | 0;
            d0 = (d0 + D) | 0;
        }

        return wordToHexLe(a0) + wordToHexLe(b0) + wordToHexLe(c0) + wordToHexLe(d0);
    }

    return md5;
});
