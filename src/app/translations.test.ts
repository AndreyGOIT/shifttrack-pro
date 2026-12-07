import { describe, expect, it } from 'vitest';
import { getMessages, locales, localeNames } from './translations';

describe('interface translations', () => {
  it('provides the same message keys for every supported language', () => {
    const finnishKeys = Object.keys(getMessages('fi')).sort();

    for (const locale of locales) {
      expect(Object.keys(getMessages(locale)).sort()).toEqual(finnishKeys);
      expect(localeNames[locale]).toBeTruthy();
    }
  });
});
