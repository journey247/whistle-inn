import { describe, expect, it } from 'vitest';
import { buildOwnerAlert, buildAirbnbReminder, ownerAlertLanguage } from './owner-alerts';

const stay = {
    id: 'b1', guestName: 'Maria Lopez', guestCount: 2, amount: 108, roomName: 'Tree House Room',
    startDate: new Date('2026-12-12T00:00:00Z'), endDate: new Date('2026-12-13T00:00:00Z'),
};

describe('buildOwnerAlert', () => {
    it('says what happened, where, when, who and how much — in Spanish', () => {
        const a = buildOwnerAlert('paid', stay, 'es');
        expect(a.title).toBe('🟢 NUEVA RESERVA: PAGADA');
        expect(a.lines).toEqual(['🛏 Tree House Room', '📅 sáb, 12 dic → dom, 13 dic (1 noche)', '👤 Maria, 2 personas', '💵 $108']);
    });

    it('says the same in English', () => {
        const a = buildOwnerAlert('paid', stay, 'en');
        expect(a.title).toBe('🟢 NEW BOOKING: PAID');
        expect(a.lines).toEqual(['🛏 Tree House Room', '📅 Sat, Dec 12 → Sun, Dec 13 (1 night)', '👤 Maria, 2 guests', '💵 $108']);
    });

    it('names the whole house, plural nights and cents', () => {
        const a = buildOwnerAlert('paid', { ...stay, roomName: null, guestCount: 1, amount: 1620.5, endDate: new Date('2026-12-15T00:00:00Z') }, 'es');
        expect(a.lines).toEqual(['🏠 TODA LA CASA', '📅 sáb, 12 dic → mar, 15 dic (3 noches)', '👤 Maria, 1 persona', '💵 $1,620.50']);
    });

    it('leaves money off a cancellation', () => {
        const a = buildOwnerAlert('cancelled', stay, 'es');
        expect(a.title).toBe('🔴 RESERVA CANCELADA');
        expect(a.lines.join()).not.toContain('$');
    });

    it('tells her what to do with a request', () => {
        expect(buildOwnerAlert('requested', stay, 'es').lines.at(-1)).toBe('👉 Toca aquí para aprobar o rechazar');
    });

    it('links straight to the booking', () => {
        expect(buildOwnerAlert('paid', stay, 'es').url).toMatch(/\/admin\?booking=b1$/);
    });

    it('escapes the guest name in the email', () => {
        expect(buildOwnerAlert('paid', { ...stay, guestName: '<b>x</b>' }, 'es').html).not.toContain('<b>x</b>');
    });

    it('asks her to block the dates on Airbnb', () => {
        const a = buildAirbnbReminder(stay, 'es');
        expect(a.title).toBe('🟠 BLOQUEA ESTAS FECHAS EN AIRBNB');
        expect(a.lines[0]).toBe('📅 sáb, 12 dic → dom, 13 dic (1 noche)');
    });
});

it('uses English unless the owner’s language is Spanish', () => {
    expect(ownerAlertLanguage('es')).toBe('es');
    expect(ownerAlertLanguage(undefined)).toBe('en');
    expect(ownerAlertLanguage('fr')).toBe('en');
});
