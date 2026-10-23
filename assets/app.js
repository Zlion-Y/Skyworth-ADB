/*
 * 界面交互层
 * ---------------------------------------------------------------
 * 数据流（全部在浏览器内，无任何网络请求）：
 *   input#mac / input#random
 *     -> trim()
 *     -> SkyworthADB.explain(mac, random)
 *          -> buildSource()  拼 salt + mac + random + salt
 *          -> MD5(source)    32 位 hex
 *          -> 前 16 位 / 后 16 位分别按 charCode-48 求和
 *          -> result = A × B
 *     -> 渲染到 #resultValue / #trace*
 * 原来是：fetch('POST /api/calculate') -> 服务端跑同一套逻辑 -> JSON { result }
 */
(function () {
    'use strict';

    var $ = function (id) {
        return document.getElementById(id);
    };

    var el = {
        form: $('calcForm'),
        mac: $('mac'),
        random: $('random'),
        macField: $('macField'),
        randomField: $('randomField'),
        macHint: $('macHint'),
        randomHint: $('randomHint'),
        calcBtn: $('calcBtn'),
        resetBtn: $('resetBtn'),
        resultCard: $('resultCard'),
        resultValue: $('resultValue'),
        resultNote: $('resultNote'),
        copyBtn: $('copyBtn'),
        copyLabel: $('copyLabel'),
        trace: $('trace'),
        traceSource: $('traceSource'),
        traceMd5: $('traceMd5'),
        traceSum: $('traceSum'),
        toast: $('toast')
    };

    var HINTS = {
        mac: el.macHint.dataset.default || el.macHint.textContent,
        random: el.randomHint.dataset.default || el.randomHint.textContent
    };

    var toastTimer = null;
    var copyTimer = null;
    var lastResult = '';
    var lastInputs = { mac: '', random: '' };

    /* ------------------------- 反馈：Toast ------------------------- */
    function showToast(message, type) {
        el.toast.textContent = message;
        el.toast.dataset.type = type === 'error' ? 'error' : 'success';
        el.toast.dataset.visible = 'true';

        window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(function () {
            el.toast.dataset.visible = 'false';
        }, type === 'error' ? 3200 : 1900);
    }

    /* ------------------------- 反馈：字段校验 ------------------------- */
    function setFieldError(name, message) {
        var field = name === 'mac' ? el.macField : el.randomField;
        var hint = name === 'mac' ? el.macHint : el.randomHint;
        var input = name === 'mac' ? el.mac : el.random;

        field.dataset.invalid = 'true';
        hint.textContent = message;
        input.setAttribute('aria-invalid', 'true');
    }

    function clearFieldError(name) {
        var field = name === 'mac' ? el.macField : el.randomField;
        var hint = name === 'mac' ? el.macHint : el.randomHint;
        var input = name === 'mac' ? el.mac : el.random;

        if (field.dataset.invalid !== 'true') {
            return;
        }
        field.dataset.invalid = 'false';
        hint.textContent = HINTS[name];
        input.removeAttribute('aria-invalid');
    }

    function clearAllErrors() {
        clearFieldError('mac');
        clearFieldError('random');
    }

    /* ------------------------- 渲染 ------------------------- */
    function resetResult() {
        lastResult = '';
        lastInputs = { mac: '', random: '' };
        el.resultCard.dataset.state = 'idle';
        el.resultCard.dataset.pulse = 'false';
        el.resultCard.dataset.stale = 'false';
        el.resultValue.dataset.filled = 'false';
        el.resultValue.textContent = '等待输入';
        el.resultNote.textContent = '结果在本地实时计算，不会发送到服务器';
        el.copyBtn.disabled = true;
        el.trace.hidden = true;
        el.trace.open = false;
        el.traceSource.textContent = '—';
        el.traceMd5.textContent = '—';
        el.traceSum.textContent = '—';
    }

    function renderResult(data) {
        lastResult = String(data.result);
        lastInputs = { mac: data.mac, random: data.random };

        el.resultValue.dataset.filled = 'true';
        el.resultValue.textContent = lastResult;
        el.resultCard.dataset.state = 'filled';
        el.resultCard.dataset.stale = 'false';
        el.resultNote.textContent = 'MAC ' + data.mac + ' · 随机码 ' + data.random;
        el.copyBtn.disabled = false;

        // 重新触发一次数值出现动画
        el.resultCard.dataset.pulse = 'false';
        void el.resultCard.offsetWidth;
        el.resultCard.dataset.pulse = 'true';

        el.traceSource.textContent = data.source;
        el.traceMd5.textContent = data.md5;
        el.traceSum.textContent = data.beforeSum + ' × ' + data.afterSum + ' = ' + data.result;
        el.trace.hidden = false;
    }

    /** 输入变化后，把旧结果标记为过期，避免用户抄到上一次的密码 */
    function syncStaleState() {
        if (!lastResult) {
            return;
        }
        var mac = el.mac.value.trim();
        var random = el.random.value.trim();
        var stale = mac !== lastInputs.mac || random !== lastInputs.random;

        el.resultCard.dataset.stale = stale ? 'true' : 'false';
        el.copyBtn.disabled = stale;
        el.resultNote.textContent = stale
            ? '输入已修改，点击「计算动态密码」刷新结果'
            : 'MAC ' + lastInputs.mac + ' · 随机码 ' + lastInputs.random;
    }

    /* ------------------------- 主流程 ------------------------- */
    function compute() {
        clearAllErrors();

        var mac = el.mac.value.trim();
        var random = el.random.value.trim();
        var ok = true;

        if (!mac) {
            setFieldError('mac', '请输入 MAC 地址');
            ok = false;
        }
        if (!random) {
            setFieldError('random', '请输入随机码');
            ok = false;
        }
        if (!ok) {
            (mac ? el.random : el.mac).focus();
            showToast('请先补全 MAC 地址与随机码', 'error');
            return false;
        }

        try {
            var data = window.SkyworthADB.explain(mac, random);
            renderResult(data);
            return true;
        } catch (error) {
            resetResult();
            showToast('计算失败：' + (error && error.message ? error.message : '未知错误'), 'error');
            return false;
        }
    }

    /* ------------------------- 复制 ------------------------- */
    function legacyCopy(text) {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', 'readonly');
        area.style.position = 'fixed';
        area.style.top = '-1000px';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();

        var ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }
        document.body.removeChild(area);
        return ok;
    }

    function copyResult() {
        if (!lastResult) {
            return;
        }

        var text = lastResult;
        var settled = false;
        var timer = null;

        var success = function () {
            if (settled) {
                return;
            }
            settled = true;
            window.clearTimeout(timer);
            el.copyLabel.textContent = '已复制';
            window.clearTimeout(copyTimer);
            copyTimer = window.setTimeout(function () {
                el.copyLabel.textContent = '复制';
            }, 1600);
            showToast('动态密码已复制');
        };

        var fallback = function () {
            if (settled) {
                return;
            }
            if (legacyCopy(text)) {
                success();
            } else {
                settled = true;
                window.clearTimeout(timer);
                showToast('复制失败，请长按数字手动复制', 'error');
            }
        };

        if (navigator.clipboard && window.isSecureContext) {
            // 某些浏览器（无用户手势/无权限）会让 writeText 长期挂起，兜底超时切到 execCommand
            timer = window.setTimeout(fallback, 800);
            navigator.clipboard.writeText(text).then(success, fallback);
        } else {
            fallback();
        }
    }

    /* ------------------------- 事件绑定 ------------------------- */
    function bind() {
        el.form.addEventListener('submit', function (event) {
            event.preventDefault();
            compute();
        });

        el.copyBtn.addEventListener('click', copyResult);

        el.resetBtn.addEventListener('click', function () {
            el.mac.value = '';
            el.random.value = '';
            clearAllErrors();
            resetResult();
            el.mac.focus();
            showToast('已清空');
        });

        // 输入即清除该字段的错误提示，并同步结果过期状态
        el.mac.addEventListener('input', function () {
            clearFieldError('mac');
            syncStaleState();
        });
        el.random.addEventListener('input', function () {
            clearFieldError('random');
            syncStaleState();
        });

        // macOS / Windows 均可用的快捷键
        document.addEventListener('keydown', function (event) {
            var meta = event.ctrlKey || event.metaKey;
            if (meta && (event.key === 'Enter' || event.key === 'k' || event.key === 'K')) {
                event.preventDefault();
                compute();
            }
        });

        // 桌面端自动聚焦，移动端不主动弹键盘
        if (window.matchMedia && window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 720) {
            el.mac.focus();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () {
            resetResult();
            bind();
        });
    } else {
        resetResult();
        bind();
    }
})();
