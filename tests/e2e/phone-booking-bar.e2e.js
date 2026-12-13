// The phone booking bar, as a guest on an iPhone-sized screen. Run in CI
// against the throwaway site (see .github/workflows/e2e.yml).
//
// Checks the bar stays away while a page's own booking button is on screen,
// appears once it is scrolled away, opens the booking window, never covers the
// end of the page, offers the phone call while booking is paused, and is
// absent on a computer. It only reads the site; nothing is booked.
//
//   E2E_BASE_URL  default http://localhost:3000
//   E2E_SHOTS     optional folder for screenshots

const path = require('path');
const puppeteer = require('puppeteer');

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const PHONE = { width: 375, height: 812, isMobile: true, hasTouch: true };
const PAGES = ['/', '/rooms', '/gallery', '/stay/i-80-road-closure-lodging', '/stay/large-group-lodging', '/stay/couples-getaway'];

const step = name => console.log(`→ ${name}`);
const assert = (ok, message) => { if (!ok) throw new Error(message); };

/** Open a page with online booking on or paused, whatever the database says. */
async function open(browser, url, { paused = false, viewport = PHONE } = {}) {
    const page = await browser.newPage();
    await page.setViewport(viewport);
    await page.setRequestInterception(true);
    page.on('request', async req => {
        // The window lists the house only beside rooms, and CI's database has none.
        if (req.url().endsWith('/api/rooms')) {
            return req.respond({
                contentType: 'application/json',
                body: JSON.stringify([{ slug: 'test-room', name: 'Test Room', beds: '1 Queen', weekdayPrice: 110, weekendPrice: 110, maxGuests: 2 }]),
            });
        }
        if (!req.url().endsWith('/api/settings/public')) return req.continue();
        const settings = await fetch(req.url()).then(r => r.json());
        return req.respond({
            contentType: 'application/json',
            body: JSON.stringify({ ...settings, onlineCheckoutEnabled: !paused, contactName: 'Nora', contactPhone: '(530) 555-0100' }),
        });
    });
    const settled = page.waitForResponse(r => r.url().endsWith('/api/settings/public'));
    await page.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    await settled;
    return page;
}

const scrollTo = (page, y) => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), y);

const barState = (page, want) => page.waitForFunction(w => {
    const bar = document.querySelector('[data-phone-bar]');
    const s = bar && getComputedStyle(bar);
    const up = Boolean(bar) && s.visibility === 'visible' && Math.round(bar.getBoundingClientRect().bottom) === window.innerHeight;
    return w === 'shown' ? up : Boolean(bar) && s.visibility === 'hidden';
}, { timeout: 10000 }, want);

const barText = page => page.$eval('[data-phone-bar]', b => b.innerText);

/** The page's longest stretch without a booking button: somewhere the bar is needed. */
const middle = page => page.evaluate(() => document.documentElement.scrollHeight / 2);

async function shot(page, name) {
    if (process.env.E2E_SHOTS) await page.screenshot({ path: path.join(process.env.E2E_SHOTS, `${name}.png`) });
}

(async () => {
    const browser = await puppeteer.launch({
        headless: true,
        // GitHub's Ubuntu runners block Chrome's sandbox via AppArmor.
        args: process.env.CI ? ['--no-sandbox'] : [],
    });
    try {
        for (const url of PAGES) {
            step(`${url}: bar shows mid-page, clears the booking button and the end of the page`);
            const page = await open(browser, url);
            await scrollTo(page, await middle(page));
            await barState(page, 'shown');
            assert((await barText(page)).includes('Check availability'), `${url}: no booking button in the bar`);
            await shot(page, `bar${url.replace(/\W+/g, '-')}`);

            const fits = await page.evaluate(() => {
                const bar = document.querySelector('[data-phone-bar]');
                const inside = [...bar.querySelectorAll('button, a, p')].every(el => {
                    const r = el.getBoundingClientRect();
                    return r.left >= 0 && r.right <= window.innerWidth;
                });
                return inside && document.documentElement.scrollWidth <= window.innerWidth;
            });
            assert(fits, `${url}: the bar runs off the side of the screen`);

            await page.evaluate(() => [...document.querySelectorAll('[data-booking-button]')].pop().scrollIntoView({ block: 'center', behavior: 'instant' }));
            await barState(page, 'hidden');

            await scrollTo(page, 1e6);
            const covered = await page.evaluate(() => {
                const top = window.innerHeight - document.querySelector('[data-phone-bar]').offsetHeight;
                return [...document.querySelectorAll('main a, main button')]
                    .filter(el => !el.closest('[data-phone-bar]') && el.getBoundingClientRect().bottom > top).length;
            });
            assert(covered === 0, `${url}: ${covered} links sit under the bar at the end of the page`);
            await page.close();
        }

        step('the home page prices stay clear of the card below them on every screen size');
        for (const [width, height] of [[320, 568], [375, 667], [390, 664], [375, 812], [768, 1024], [1280, 720], [1366, 650], [1440, 900]]) {
            for (const paused of [false, true]) {
                const home = await open(browser, '/', { paused, viewport: { ...PHONE, width, height, isMobile: width < 640 } });
                await home.waitForFunction(p => document.body.innerText.includes('Online booking is paused') === p, { timeout: 10000 }, paused);
                const gap = await home.evaluate(() =>
                    document.querySelector('[data-stats-card]').getBoundingClientRect().top
                    - document.querySelector('[data-from-prices]').getBoundingClientRect().bottom);
                assert(gap >= 0, `${width}x${height}${paused ? ', paused' : ''}: the card covers ${Math.round(-gap)}px of the prices`);
                await home.close();
            }
        }

        step('scrolling down the home page never leaves a guest without a booking button');
        const home = await open(browser, '/');
        for (let y = 0; y <= 1000; y += 100) {
            await scrollTo(home, y);
            await new Promise(r => setTimeout(r, 500));
            const reachable = await home.evaluate(() => {
                if (getComputedStyle(document.querySelector('[data-phone-bar]')).visibility === 'visible') return true;
                let opacity = 1;
                for (let el = document.querySelector('[data-booking-button]'); el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
                return opacity >= 0.2;
            });
            assert(reachable, `Scrolled ${y}px: the page's button has faded out and the bar is not up`);
        }
        await home.close();

        step('pressing the bar opens the booking window, and closing it returns to the bar');
        const page = await open(browser, '/stay/couples-getaway');
        await scrollTo(page, await middle(page));
        await barState(page, 'shown');
        await page.tap('[data-phone-bar] button');
        await page.waitForSelector('[role="dialog"]', { timeout: 20000 });
        await page.waitForFunction(() => document.querySelector('[role="dialog"]').contains(document.activeElement));
        await shot(page, 'window-open');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement?.closest('[data-phone-bar]'), { timeout: 5000 });
        await page.close();

        step('the booking window shows the same all-in whole-house price as the home page');
        const front = await open(browser, '/');
        const advertised = (await front.$eval('[data-from-prices]', e => e.innerText)).match(/Whole house from (\$[\d,.]+)/)[1];
        await front.evaluate(() => document.querySelector('[data-booking-button]').click());
        await front.waitForSelector('[data-house-prices]', { timeout: 20000 });
        const option = await front.$eval('[data-house-option]', e => e.innerText);
        assert(option.includes(advertised), `The page says ${advertised} but the window says: ${option}`);
        assert(!/per night/i.test(option), `The window shows a nightly rate without the cleaning fee: ${option}`);
        const overflow = await front.$eval('[data-house-option]', e => e.scrollWidth > e.clientWidth);
        assert(!overflow, 'The whole-house price runs out of its box');
        await shot(front, 'window-house-price');
        await front.close();

        step('while booking is paused the bar offers the phone call instead');
        const pausedPage = await open(browser, '/stay/couples-getaway', { paused: true });
        await scrollTo(pausedPage, await middle(pausedPage));
        await barState(pausedPage, 'shown');
        await pausedPage.waitForFunction(() => document.querySelector('[data-phone-bar]').innerText.includes('paused'));
        const tel = await pausedPage.$eval('[data-phone-bar] a', a => a.getAttribute('href'));
        assert(tel === 'tel:5305550100', `Call link goes to ${tel}`);
        await shot(pausedPage, 'paused');
        await pausedPage.close();

        step('no bar on a computer');
        const desktop = await open(browser, '/', { viewport: { width: 1280, height: 800 } });
        await scrollTo(desktop, 3000);
        assert(await desktop.$eval('[data-phone-bar]', b => getComputedStyle(b).display === 'none'), 'The bar shows on a computer');
        await shot(desktop, 'desktop');
        await desktop.close();

        console.log('E2E phone booking bar test passed');
        await browser.close();
    } catch (err) {
        console.error(err);
        await browser.close();
        process.exit(1);
    }
})();
