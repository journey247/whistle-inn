/** What the phone-alerts card should offer on this device. */
export type PhoneAlertState = 'needs-home-screen' | 'unsupported' | 'blocked' | 'off' | 'on';

export function phoneAlertState(d: {
    isIos: boolean;
    /** Opened from its Home Screen icon. */
    standalone: boolean;
    supported: boolean;
    permission: NotificationPermission;
    subscribed: boolean;
}): PhoneAlertState {
    // iPhones offer alerts only to a site opened from the Home Screen.
    if (d.isIos && !d.standalone) return 'needs-home-screen';
    if (!d.supported) return 'unsupported';
    if (d.permission === 'denied') return 'blocked';
    return d.permission === 'granted' && d.subscribed ? 'on' : 'off';
}
