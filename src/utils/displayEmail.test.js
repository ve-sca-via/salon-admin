import { describe, it, expect } from 'vitest';
import { displayEmail, isSystemEmail } from './displayEmail';

describe('displayEmail', () => {
  it('keeps a real email', () => {
    expect(displayEmail('owner@salon.in', '+919876543210')).toBe('owner@salon.in');
  });

  it('shows the phone instead of a buyer system email', () => {
    expect(displayEmail('buyer.9876543210@phone.lubist.internal', '+919876543210')).toBe(
      'Phone login · +919876543210'
    );
  });

  it('says phone login when there is no phone to show', () => {
    expect(displayEmail('buyer.9876543210@phone.lubist.internal')).toBe('Phone login (no email)');
  });

  it('handles a missing email', () => {
    expect(displayEmail(null)).toBe('N/A');
    expect(isSystemEmail(undefined)).toBe(false);
  });
});
