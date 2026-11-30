import { describe, expect, it } from 'vitest';

import { cjkSheetFor } from './cjkFonts';

describe('cjkSheetFor', () => {
    it('the sheet of each language of Chinese, Japanese and Korean', () => {
        expect(cjkSheetFor('ja')).toBe('jp');
        expect(cjkSheetFor('ko-KR')).toBe('kr');
        expect(cjkSheetFor('zh-CN')).toBe('sc');
        expect(cjkSheetFor('zh_TW')).toBe('tc');
        expect(cjkSheetFor('zh-Hant')).toBe('tc');
        expect(cjkSheetFor('zh-HK')).toBe('hk');
    });

    it('none for the other languages', () => {
        expect(cjkSheetFor('es-MX')).toBeNull();
        expect(cjkSheetFor('en-us')).toBeNull();
        expect(cjkSheetFor()).toBeNull();
    });
});
