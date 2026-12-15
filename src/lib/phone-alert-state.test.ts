import { expect, it } from 'vitest';
import { phoneAlertState } from './phone-alert-state';

const base = { isIos: true, standalone: true, supported: true, permission: 'default' as const, subscribed: false };

it('walks an iPhone from Safari to alerts on', () => {
    expect(phoneAlertState({ ...base, standalone: false, supported: false })).toBe('needs-home-screen');
    expect(phoneAlertState(base)).toBe('off');
    expect(phoneAlertState({ ...base, permission: 'granted', subscribed: true })).toBe('on');
});
it('says blocked only when she refused', () => {
    expect(phoneAlertState({ ...base, permission: 'denied' })).toBe('blocked');
    expect(phoneAlertState({ ...base, permission: 'granted' })).toBe('off');
});
it('tells an old iPhone or browser it cannot get alerts', () => {
    expect(phoneAlertState({ ...base, supported: false })).toBe('unsupported');
    expect(phoneAlertState({ ...base, isIos: false, standalone: false, supported: false })).toBe('unsupported');
});
