import { SITE_URL } from '@/config/property';
import { escapeHtml } from '@/lib/html';
import { stayNightCount } from '@/lib/stay-dates';

/**
 * What the owner reads when something happens to a booking.
 *
 * Written for someone who gets lost in long messages: the title says what
 * happened, then one short line each for the room, the dates, the guest and
 * the money, always in that order. The phone alert and the email say the same
 * thing. Keep new wording this short, and in every language below.
 */
export type OwnerLanguage = 'en' | 'es';
export type OwnerAlertKind = 'paid' | 'cancelled' | 'requested' | 'payment_failed';

export type OwnerAlertStay = {
    id: string;
    guestName: string;
    guestCount: number;
    amount: number;
    startDate: Date;
    endDate: Date;
    /** null = the whole house. */
    roomName: string | null;
};

export type OwnerAlert = {
    title: string;
    lines: string[];
    /** Where tapping the alert goes. */
    url: string;
    linkText: string;
    /** The same content as an email body. */
    html: string;
};

const WORDS = {
    en: {
        titles: {
            paid: '🟢 NEW BOOKING: PAID',
            cancelled: '🔴 BOOKING CANCELLED',
            requested: '🟡 NEW BOOKING REQUEST',
            payment_failed: '🟠 PAYMENT DID NOT WORK',
        },
        approve: '👉 Tap here to approve or decline',
        wholeHouse: 'WHOLE HOUSE',
        nights: (n: number) => `${n} night${n === 1 ? '' : 's'}`,
        guests: (n: number) => `${n} guest${n === 1 ? '' : 's'}`,
        see: 'See booking',
        airbnbTitle: '🟠 BLOCK THESE DATES ON AIRBNB',
        airbnbWhy: '👉 So nobody else books them there',
        openAirbnb: 'Open Airbnb',
        testTitle: '✅ TEST: YOUR ALERTS WORK',
        testLine: 'You will get a message like this for each booking.',
    },
    es: {
        titles: {
            paid: '🟢 NUEVA RESERVA: PAGADA',
            cancelled: '🔴 RESERVA CANCELADA',
            requested: '🟡 NUEVA SOLICITUD DE RESERVA',
            payment_failed: '🟠 EL PAGO NO FUNCIONÓ',
        },
        approve: '👉 Toca aquí para aprobar o rechazar',
        wholeHouse: 'TODA LA CASA',
        nights: (n: number) => `${n} noche${n === 1 ? '' : 's'}`,
        guests: (n: number) => `${n} persona${n === 1 ? '' : 's'}`,
        see: 'Ver reserva',
        airbnbTitle: '🟠 BLOQUEA ESTAS FECHAS EN AIRBNB',
        airbnbWhy: '👉 Para que nadie más las reserve allí',
        openAirbnb: 'Abrir Airbnb',
        testTitle: '✅ PRUEBA: TUS AVISOS FUNCIONAN',
        testLine: 'Recibirás un mensaje así con cada reserva.',
    },
} satisfies Record<OwnerLanguage, unknown>;

/** OWNER_LANGUAGE for this site; English unless it is a language we write. */
export function ownerAlertLanguage(raw: string | undefined = process.env.OWNER_LANGUAGE): OwnerLanguage {
    return raw?.trim().toLowerCase() === 'es' ? 'es' : 'en';
}

const DAYS = {
    en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
};
const MONTHS = {
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
};

/** "Sat, Dec 12" / "sáb, 12 dic". Stay dates are UTC midnights. */
function day(date: Date, lang: OwnerLanguage): string {
    const weekday = DAYS[lang][date.getUTCDay()];
    const month = MONTHS[lang][date.getUTCMonth()];
    return lang === 'es' ? `${weekday}, ${date.getUTCDate()} ${month}` : `${weekday}, ${month} ${date.getUTCDate()}`;
}

function datesLine(stay: OwnerAlertStay, lang: OwnerLanguage): string {
    const nights = WORDS[lang].nights(stayNightCount(stay.startDate, stay.endDate));
    return `📅 ${day(stay.startDate, lang)} → ${day(stay.endDate, lang)} (${nights})`;
}

const dollars = (n: number) =>
    `$${n.toLocaleString('en-US', Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function finish(title: string, lines: string[], url: string, linkText: string): OwnerAlert {
    const html = `
        <div style="font-family:Arial,sans-serif;max-width:480px;color:#0f172a">
            <h1 style="font-size:24px;margin:0 0 16px">${escapeHtml(title)}</h1>
            ${lines.map(l => `<p style="font-size:20px;line-height:1.4;margin:0 0 12px">${escapeHtml(l)}</p>`).join('')}
            <p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#DAA520;color:#0f172a;font-size:20px;font-weight:bold;padding:14px 24px;border-radius:10px;text-decoration:none;display:inline-block">${escapeHtml(linkText)}</a></p>
        </div>`;
    return { title, lines, url, linkText, html };
}

export function buildOwnerAlert(kind: OwnerAlertKind, stay: OwnerAlertStay, lang: OwnerLanguage): OwnerAlert {
    const w = WORDS[lang];
    // First name only: the alert passes through a third party and shows on a lock screen.
    const firstName = stay.guestName.trim().split(/\s+/)[0] || stay.guestName;
    const lines = [
        stay.roomName ? `🛏 ${stay.roomName}` : `🏠 ${w.wholeHouse}`,
        datesLine(stay, lang),
        `👤 ${firstName}, ${w.guests(stay.guestCount)}`,
    ];
    // No money on a cancellation: how much goes back depends on the policy.
    if (kind !== 'cancelled') lines.push(`💵 ${dollars(stay.amount)}`);
    if (kind === 'requested') lines.push(w.approve);
    return finish(w.titles[kind], lines, `${SITE_URL}/admin?booking=${encodeURIComponent(stay.id)}`, w.see);
}

/** Airbnb reads our calendar only every few hours; until then it can sell the same dates. */
export function buildAirbnbReminder(stay: OwnerAlertStay, lang: OwnerLanguage): OwnerAlert {
    const w = WORDS[lang];
    return finish(w.airbnbTitle, [datesLine(stay, lang), w.airbnbWhy], 'https://www.airbnb.com/hosting', w.openAirbnb);
}

export function buildTestAlert(lang: OwnerLanguage): OwnerAlert {
    const w = WORDS[lang];
    return finish(w.testTitle, [w.testLine], `${SITE_URL}/admin`, w.see);
}
