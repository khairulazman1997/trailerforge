import { describe, expect, it } from 'vitest';
import { isAllowedPermission } from './window-policy.js';

describe('window permissions', () => {
  it('grants fullscreen (video players) and nothing else', () => {
    expect(isAllowedPermission('fullscreen')).toBe(true);
    for (const p of [
      'media',
      'notifications',
      'geolocation',
      'clipboard-read',
      'openExternal',
      'display-capture',
    ])
      expect(isAllowedPermission(p)).toBe(false);
  });
});
