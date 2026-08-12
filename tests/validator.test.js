'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const config = require('../config/default.json');
const { validateHeaders, validateConfig, qualitySummary } = require('../src/validator');

describe('validateHeaders', () => {
    it('支持搜索与推荐UV替代总流量，并提示估算CVR', () => {
        const headers = ['商品编码', '商品名称', '本期GMV', '上期GMV', '本期客单价', '上期客单价', '本期搜索曝光UV', '上期搜索曝光UV', '本期推荐曝光UV', '上期推荐曝光UV'];
        const result = validateHeaders(headers, config);
        assert.equal(result.valid, true);
        assert.equal(result.warnings.length, 2);
    });

    it('拒绝缺少流量字段', () => {
        const headers = ['商品编码', '商品名称', '本期GMV', '上期GMV', '本期客单价', '上期客单价'];
        const result = validateHeaders(headers, config);
        assert.equal(result.valid, false);
        assert.ok(result.errors.some(error => error.includes('流量字段')));
    });
});

describe('validateConfig', () => {
    it('默认配置合法', () => assert.equal(validateConfig(config).valid, true));
    it('拒绝倒置的严重阈值', () => assert.equal(validateConfig({ ...config, gmvCriticalDrop: -0.1 }).valid, false));
});

describe('qualitySummary', () => {
    it('统计质量告警与评分', () => {
        const summary = qualitySummary([{ valid: true, qualityFlags: [] }, { valid: true, qualityFlags: ['口径'] }, { valid: false, qualityFlags: ['缺字段'] }]);
        assert.equal(summary.totalRows, 3);
        assert.equal(summary.flaggedRows, 2);
        assert.equal(summary.invalidRows, 1);
        assert.ok(summary.score < 1);
    });
});
