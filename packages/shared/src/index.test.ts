import { describe, it, expect } from 'vitest';
import { SHARED_VERSION } from './index';

describe('shared package', () => {
  it('expone una versión', () => {
    expect(SHARED_VERSION).toBe('0.0.1');
  });
});
