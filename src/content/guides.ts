/**
 * Landing pages for the searches guests actually make: stranded by an I-80
 * closure, heading up to ski, coming to watch trains, planning a party, or
 * prospecting for gold. Each one renders at /stay/<slug>.
 *
 * Keep every claim checkable. No drive times, train schedules or claim rules
 * are stated here on purpose: they change, and a wrong one costs trust.
 */

export type Guide = {
    slug: string;
    /**
     * Day this page's wording last changed (YYYY-MM-DD). Bump it whenever you
     * edit the guide: it is the sitemap's lastmod, and Google stops trusting
     * lastmod on a site whose dates don't match real changes.
     */
    updated: string;
    /** Short label for links. */
    label: string;
    /** <title>, ~60 characters. */
    metaTitle: string;
    /** Meta description, ~155 characters. */
    metaDescription: string;
    heading: string;
    intro: string;
    image: string;
    imageAlt: string;
    sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
    ctaHeading: string;
    ctaText: string;
    /**
     * Short questions and answers, shown under the sections and sent as
     * FAQPage structured data. Answer only what is true today: no counts,
     * schedules or drive times.
     */
    faqs?: { q: string; a: string }[];
};

export const GUIDES: Guide[] = [
    {
        slug: 'i-80-road-closure-lodging',
        updated: '2026-12-09',
        label: 'I-80 closed? Stay the night',
        metaTitle: 'I-80 Closed at Donner Summit? A Room Tonight in Alta, CA',
        metaDescription:
            'I-80 closed or under chain control over Donner Summit? Wait it out in a warm bed in Alta, CA. Book one night, a room for two or a whole house for 14. Call Nora.',
        heading: 'I-80 closed? Trade the car for a warm bed',
        intro:
            'When a Sierra storm shuts I-80 over Donner Summit, nobody can tell you when it will reopen. It might be an hour. It might be tomorrow morning. The Whistle Inn is right off I-80 in Alta, and one night is all you need to book: get off the road, cook a real dinner, sleep, and drive up when the road is clear.',
        image: '/Exterior.webp',
        imageAlt: 'The Whistle Inn, a Victorian farmhouse in Alta, California',
        sections: [
            {
                heading: 'Call first, then drive',
                paragraphs: [
                    'Nora is on site and can tell you in one call what is open tonight, whether that is a single room for two or the whole house for a carload of skiers. You can also check open dates and book online.',
                ],
            },
            {
                heading: 'Check where the closure starts',
                paragraphs: [
                    'Caltrans and the CHP close I-80 at different points depending on the storm. Sometimes traffic is held higher up the mountain, and Alta is on the open side. Sometimes the road is closed all the way down at Colfax, below Alta. Look at Caltrans QuickMap before you set out, and if the closure starts below Alta, call Nora before you drive so you are not caught between the two.',
                ],
            },
            {
                heading: 'Better yet, beat the storm',
                paragraphs: [
                    'The people who never sit in a closure are the ones who stop the night before. When the forecast calls for a big storm, book a night in Alta on the way up. You sleep in a bed instead of a car, and you are already on the mountain side of the traffic when the road reopens.',
                    'Heading up to ski? See our guide to the ski resorts up the road. The whole house sleeps up to 14, with a full kitchen for an early breakfast before the drive.',
                ],
            },
            {
                heading: 'Before you drive',
                paragraphs: ['Conditions change fast in a Sierra storm. Check the road before you go:'],
                bullets: [
                    'Caltrans QuickMap: quickmap.dot.ca.gov',
                    'Caltrans highway information line: 1-800-427-7623',
                    'Carry chains in winter. Chain controls are common on I-80 over the summit.',
                ],
            },
        ],
        faqs: [
            {
                q: 'Can I book just one night?',
                a: 'Yes. One night is the minimum, for a single room or the whole house.',
            },
            {
                q: 'Can I get to Alta while I-80 is closed?',
                a: 'It depends on where the closure starts. If traffic is held above Alta you can usually reach us. If the road is closed down at Colfax, you may not be able to. Check Caltrans QuickMap and call Nora before you drive.',
            },
            {
                q: 'What if the road reopens and I don’t need the room?',
                a: 'Our cancellation policy gives a full refund up to 48 hours before check-in. A booking for tonight is already inside that window, so the first night is not refundable. We would rather tell you now than surprise you later.',
            },
            {
                q: 'What time is check-in?',
                a: 'Check-in is from 4 pm and check-out is at 11 am. Call Nora if you are arriving late or need something different.',
            },
        ],
        ctaHeading: 'Get off the road',
        ctaText: 'Check open dates online, or call Nora about tonight.',
    },
    {
        slug: 'ski-resorts-near-alta-ca',
        updated: '2026-12-10',
        label: 'Ski group lodging',
        metaTitle: 'Ski Group Lodging Near Donner Summit, Sleeps 14 | Whistle Inn',
        metaDescription:
            'Ski trip for the whole crew? Book the whole Whistle Inn in Alta, CA: sleeps 14, full kitchen, on I-80 below Sugar Bowl, Boreal, Soda Springs and Donner Ski Ranch.',
        heading: 'Ski group lodging below Donner Summit: one house, sleeps 14',
        intro:
            'Ski trips fall apart over lodging. Half the group is in a condo, the other half is in a motel, and nobody can find a kitchen big enough for dinner. Book the whole Whistle Inn and the crew stays together: five bedrooms, four and a half baths and room for up to 14, on I-80 in Alta, below the Donner Summit resorts.',
        image: '/LivingRoom.webp',
        imageAlt: 'The living room at The Whistle Inn, with room for a whole ski group',
        sections: [
            {
                heading: 'Why groups book the whole house',
                paragraphs: [],
                bullets: [
                    'Everyone under one roof: five named bedrooms plus a sofa bed in the living space',
                    'Four and a half baths, so mornings don’t turn into a line',
                    'A full kitchen and a dining table that seats the crew, for big breakfasts and cheap dinners',
                    'One booking and one bill, easy to split',
                    'A saltwater pool and outdoor bar for the spring trip',
                ],
            },
            {
                heading: 'One house, a resort for every skier',
                paragraphs: [
                    'Most groups have a mix: the strong skiers, the park kids, the first-timers and the one who would rather skate ski. The Donner Summit resorts sit close together on I-80, so everyone can pick their own mountain and still come home to the same house.',
                ],
                bullets: [
                    'Sugar Bowl: the largest resort on Donner Summit, for the strongest skiers in the group',
                    'Boreal Mountain: terrain parks, night skiing (check the current schedule) and Woodward Tahoe’s indoor park at the base',
                    'Soda Springs Mountain Resort: gentle terrain and tubing for beginners and kids',
                    'Donner Ski Ranch: a smaller ski area on Donner Pass Road',
                    'Royal Gorge: cross-country skiing on about 200 km of trails, often called the largest cross-country resort in North America',
                ],
            },
            {
                heading: 'Further on: Truckee and Lake Tahoe',
                paragraphs: ['Keep going over the summit for the bigger Tahoe resorts:'],
                bullets: ['Tahoe Donner', 'Northstar California', 'Palisades Tahoe'],
            },
            {
                heading: 'Powder days start the night before',
                paragraphs: [
                    'The best snow comes with the storms that close the road. Drive up the night before, sleep in Alta, and you are already past the foothill traffic when the summit opens. If the road stays closed, the group is in a warm house with a full kitchen, not stuck in the car.',
                    'Drive times change a lot with snow, chain controls and closures. Check Caltrans QuickMap (quickmap.dot.ca.gov) before you go, and carry chains.',
                ],
            },
        ],
        faqs: [
            {
                q: 'How many skiers can stay?',
                a: 'Up to 14 in the whole house: five bedrooms, a sofa bed in the living space, and four and a half baths.',
            },
            {
                q: 'Is it close to the lifts?',
                a: 'No, and we won’t pretend it is. Alta is in the foothills below Donner Summit, a drive up I-80 to the resorts. What you get instead is room for the whole group under one roof and a place below the storm traffic.',
            },
            {
                q: 'Can we book just one or two nights?',
                a: 'Yes. One night is the minimum, which suits a quick storm-chasing trip.',
            },
            {
                q: 'What happens if I-80 closes?',
                a: 'You are already off the road. Check Caltrans QuickMap and head up when it reopens. See our I-80 closure guide for more.',
            },
            {
                q: 'Do we have to book the whole house?',
                a: 'No. A couple or a small group can book single rooms. The whole house is the way to keep a big group together.',
            },
        ],
        ctaHeading: 'Book the house for your ski trip',
        ctaText: 'Check open dates for the whole house, or call Nora to plan the group’s trip.',
    },
    {
        slug: 'train-watching',
        updated: '2026-12-09',
        label: 'Trackside train watching',
        metaTitle: 'Trackside Lodging on Donner Pass | Train Watching in Alta, CA',
        metaDescription:
            'Watch Union Pacific freight and Amtrak’s California Zephyr on the Donner Pass main line from a trackside Victorian inn in Alta, CA. Book a room or the whole house.',
        heading: 'Trackside on the Donner Pass main line',
        intro:
            'The Whistle Inn sits beside Union Pacific’s Roseville Subdivision in Alta, California: the line over Donner Pass that began as the first transcontinental railroad. Trains work the grade day and night. You watch them from the house and the yard, then walk back inside to a hot shower and a real bed.',
        image: '/balcony.webp',
        imageAlt: 'View from the balcony at The Whistle Inn',
        sections: [
            {
                heading: 'What runs past',
                paragraphs: [
                    'This is a working double-track main line, not a tourist railroad. Union Pacific freight runs around the clock, from manifests to grain trains, climbing toward the summit or easing down off it. Amtrak’s California Zephyr, between Chicago and the Bay Area, uses the same line and stops just down the road in Colfax.',
                    'Freight runs on no public timetable, so every train is a surprise. That is half the fun.',
                ],
            },
            {
                heading: 'Why this stretch of railroad',
                paragraphs: [
                    'The Central Pacific cut this line through the Sierra in the 1860s, much of it by Chinese crews working by hand. Down the canyon at Cape Horn, near Colfax, the grade still hangs on the cliff where they blasted it. Up top are the snowsheds and tunnels of Donner Pass.',
                    'In the hardest winters, Union Pacific sends its rotary snowplows over the pass, machines built for snow too deep for anything else. They don’t run every year. When they do, railfans drive in from all over.',
                ],
            },
            {
                heading: 'A house built around the railroad',
                paragraphs: [
                    'The inn is named for the whistles you will hear, and the rooms carry the theme: the Conductors Suite, the Brakeman and the Train Room among them. There is Wifi for uploading the day’s photos and a full kitchen for breakfast at odd hours. Coming with your club or a group of friends? The whole house sleeps up to 14.',
                ],
            },
            {
                heading: 'Something for whoever came along',
                paragraphs: [
                    'Not everyone in the car loves trains. The saltwater pool, the garden, the outdoor bar and the Gold Rush streets of Dutch Flat next door give them a good weekend too.',
                ],
            },
            {
                heading: 'Beyond the backyard',
                bullets: [
                    'Cape Horn overlook, on Highway 174 outside Colfax, across the canyon from the grade',
                    'The 1905 Southern Pacific depot in Colfax, home to the Colfax Heritage Museum and the Zephyr’s stop',
                    'The California State Railroad Museum in Old Sacramento, on the way up from the valley',
                ],
                paragraphs: [],
            },
            {
                heading: 'Watch safely',
                paragraphs: [
                    'The tracks and the land beside them belong to the railroad. Watch and shoot from the inn’s yard or from public places, never from the right-of-way. Trains run day and night and you will hear them. Most guests love it. Light sleepers should pack earplugs.',
                ],
            },
        ],
        faqs: [
            {
                q: 'Can I watch trains without leaving the property?',
                a: 'Yes. The inn sits right beside the line, and you can watch trains from the house and the yard.',
            },
            {
                q: 'How many trains go by?',
                a: 'It changes day to day. It is a busy freight main line and trains run day and night, so we don’t publish a count we can’t promise.',
            },
            {
                q: 'Is there a train schedule?',
                a: 'Union Pacific freight runs on no public schedule. The California Zephyr’s timetable is on amtrak.com.',
            },
            {
                q: 'Will the trains keep me up?',
                a: 'You will hear them, including at night. Most guests come for exactly that. Bring earplugs if you sleep lightly.',
            },
            {
                q: 'Can our railroad club book the whole house?',
                a: 'Yes. The whole house sleeps up to 14. Call Nora to talk through your dates.',
            },
        ],
        ctaHeading: 'Book your trackside stay',
        ctaText: 'Book a single room, or take the whole house for your group.',
    },
    {
        slug: 'train-trip-for-kids',
        updated: '2026-12-09',
        label: 'Train trip for kids',
        metaTitle: 'A Train Lover’s Trip for Kids | Trackside Stay in Alta, CA',
        metaDescription:
            'Have a child who loves trains? Stay beside the Donner Pass main line in Alta, CA and watch real freight trains roll past. Rooms or a whole house for the family.',
        heading: 'For the kid who can’t stop talking about trains',
        intro:
            'If your child lines up toy trains on the kitchen floor and knows a tank car from a boxcar, bring them somewhere the trains are real. The Whistle Inn sits beside the main line over Donner Pass in Alta, California, and big freight trains rumble past day and night.',
        image: '/Exterior.webp',
        imageAlt: 'The Whistle Inn, a Victorian farmhouse beside the railroad in Alta, California',
        sections: [
            {
                heading: 'Real trains, right outside',
                paragraphs: [
                    'This is a working Union Pacific main line, so the trains are long, loud and huge up close. You can watch them from the house and the yard. There is no timetable for freight, which means every whistle sends someone running to look.',
                ],
            },
            {
                heading: 'A room named the Train Room',
                paragraphs: [
                    'Every bedroom here has a name, and three of them come from the railroad: the Conductors Suite, the Brakeman and the Train Room. Book a room, or take the whole house when the grandparents are coming too. It sleeps up to 14.',
                ],
            },
            {
                heading: 'A train day out',
                bullets: [
                    'Watch Amtrak’s California Zephyr pull into the old depot in Colfax (check the timetable on amtrak.com)',
                    'Visit the Colfax Heritage Museum in the 1905 depot',
                    'Stop at the California State Railroad Museum in Old Sacramento on the drive up',
                    'In summer, cool off in the saltwater pool between trains',
                ],
                paragraphs: [],
            },
            {
                heading: 'Keep it safe',
                paragraphs: [
                    'Trains are faster and quieter than they look. Keep children with an adult and well away from the tracks, and watch from the yard. The pool has no lifeguard, so children must be supervised there too.',
                ],
            },
        ],
        faqs: [
            {
                q: 'Can kids see trains from the inn?',
                a: 'Yes. The inn is right beside the main line, and you can watch trains from the house and the yard.',
            },
            {
                q: 'Are the trains loud at night?',
                a: 'You will hear them. Many kids love it. If anyone sleeps lightly, pack earplugs.',
            },
        ],
        ctaHeading: 'Plan the trip they’ll talk about',
        ctaText: 'Book a room for the family, or the whole house for everyone.',
    },
    {
        slug: 'events',
        updated: '2026-12-04',
        label: 'Parties & events',
        metaTitle: 'Private Event Venue with Saltwater Pool | The Whistle Inn, Alta CA',
        metaDescription:
            'Host birthdays, reunions and celebrations at The Whistle Inn in Alta, CA: a fenced private backyard, saltwater pool, outdoor bar, and outdoor shower and restroom.',
        heading: 'Host your celebration in a private backyard',
        intro:
            'Behind the house is a fenced, private backyard made for getting together: a saltwater pool, an outdoor bar, and an outdoor shower and restroom so swimmers never have to track through the house. Book the whole house and the space is yours.',
        image: '/pool.webp',
        imageAlt: 'The saltwater pool in the private backyard at The Whistle Inn',
        sections: [
            {
                heading: 'Made for gatherings',
                paragraphs: ['Guests have celebrated birthdays, family reunions and get-togethers here.'],
                bullets: [
                    'Fenced private backyard',
                    'Saltwater pool, with optional heating',
                    'Outdoor bar',
                    'Outdoor shower and restroom',
                    'Whole house sleeps up to 14, with a full kitchen',
                ],
            },
            {
                heading: 'Plan it with Nora',
                paragraphs: [
                    'Every event is arranged with Nora ahead of time, so call before you book to talk through your plans and guest count. Quiet hours are 10 pm to 10 am, as set out in the house rules.',
                ],
            },
        ],
        ctaHeading: 'Start planning',
        ctaText: 'Check dates for the whole house, then call Nora to plan the details.',
    },
    {
        slug: 'gold-prospecting',
        updated: '2026-12-07',
        label: 'Gold prospecting',
        metaTitle: 'Gold Country Lodging for Prospectors | The Whistle Inn, Alta CA',
        metaDescription:
            'Prospect for gold in the historic Alta and Dutch Flat mining district. Stay at The Whistle Inn in Alta, CA, near the Bear River and North Fork American River.',
        heading: 'Base camp for gold prospecting',
        intro:
            'Alta sits in the heart of California’s Gold Rush country. Neighboring Dutch Flat was one of the big hydraulic mining towns, and the Bear River and the North Fork of the American River both run through the hills nearby.',
        // Stand-in until Nora has a real Bear River / gold panning photo.
        image: '/fishing.jpg',
        imageAlt: 'A river in the Sierra Nevada foothills',
        sections: [
            {
                heading: 'After a day on the river',
                paragraphs: [
                    'Come back to a hot shower, a full kitchen and a real bed. The outdoor shower in the backyard rinses off the river before you head inside, and the saltwater pool is there when the day is hot.',
                ],
            },
            {
                heading: 'Know where you can dig',
                paragraphs: [
                    'Much of the land around here is private property or covered by active mining claims. Before you pan or dig, check who owns the land and whether a claim is active, and follow the rules for public land.',
                ],
            },
        ],
        ctaHeading: 'Book your prospecting trip',
        ctaText: 'A single room for a solo trip, or the whole house for the crew.',
    },
    {
        slug: 'large-group-lodging',
        updated: '2026-12-09',
        label: 'Whole house for groups',
        metaTitle: 'Large Group Lodging Sleeps 14 | The Whistle Inn, Alta CA',
        metaDescription:
            'Book the whole Whistle Inn in Alta, CA: 5 bedrooms, 4.5 baths, sleeps 14, full kitchen, saltwater pool and fenced backyard. Family reunions, ski crews, retreats.',
        heading: 'A whole house for your group, sleeps 14',
        intro:
            'Getting a big group under one roof is hard in the Sierra foothills. Usually somebody ends up in a motel down the road. Book the whole Whistle Inn and everyone stays together: five bedrooms, four and a half baths and room for up to 14, right off I-80 in Alta, California.',
        image: '/DiningArea.webp',
        imageAlt: 'The dining area at The Whistle Inn, set for a group',
        sections: [
            {
                heading: 'Room for everyone',
                paragraphs: ['Every bedroom has its own name and character:'],
                bullets: [
                    'Conductors Suite',
                    'The Brakeman',
                    'The Train Room',
                    'Tree House Room',
                    'Starlit Room',
                    'A sofa bed in the living space for extra guests',
                ],
            },
            {
                heading: 'Space to be together',
                paragraphs: [
                    'Cook big meals in the full kitchen and sit everyone down at the dining table. Outside, the fenced private backyard has a saltwater pool (heating available), an outdoor bar, and an outdoor shower and restroom.',
                ],
            },
            {
                heading: 'Who books the whole house',
                bullets: [
                    'Family reunions and holiday gatherings',
                    'Ski and snowboard crews heading up I-80 to Donner Summit',
                    'Railroad clubs and railfan trips, with the Donner Pass main line right beside the house',
                    'Birthday weekends and milestone celebrations',
                    'Friends’ getaways and small retreats',
                ],
                paragraphs: [],
            },
        ],
        faqs: [
            {
                q: 'How many people does the whole house sleep?',
                a: 'Up to 14, across five named bedrooms and a sofa bed in the living space, with four and a half baths.',
            },
            {
                q: 'Can we have a party?',
                a: 'Parties and events need Nora’s written OK first, and quiet hours are 10 pm to 10 am. Call her to talk through your plans.',
            },
        ],
        ctaHeading: 'Book the whole house',
        ctaText: 'Check open dates online, or call Nora to talk through your group’s plans.',
    },
    {
        slug: 'lodging-near-dutch-flat-colfax',
        updated: '2026-12-08',
        label: 'Near Dutch Flat, Gold Run & Colfax',
        metaTitle: 'Lodging Near Dutch Flat, Gold Run & Colfax, CA | The Whistle Inn',
        metaDescription:
            'Looking for a place to stay near Dutch Flat, Gold Run, Colfax or Emigrant Gap? The Whistle Inn in Alta, CA, on I-80, has rooms and a whole house that sleeps 14.',
        heading: 'Lodging near Dutch Flat, Gold Run and Colfax',
        intro:
            'Places to stay are few and far between along this stretch of I-80. The Whistle Inn is in Alta, next door to Dutch Flat, and an easy base for visiting Gold Run, Colfax and Emigrant Gap, or for heading on to Donner Summit.',
        image: '/Exterior.webp',
        imageAlt: 'The Whistle Inn, a Victorian farmhouse in Alta, California',
        sections: [
            {
                heading: 'Visiting family or friends nearby',
                paragraphs: [
                    'Coming up for a wedding, a holiday or a visit in the foothill towns? Book a single room for two, or take the whole house when the whole family is coming.',
                ],
            },
            {
                heading: 'Gold Rush and railroad country',
                paragraphs: [
                    'Dutch Flat and Gold Run grew up in the Gold Rush, and the railroad over Donner Pass runs right past the inn. See our guides to train watching and gold prospecting for ideas.',
                ],
            },
            {
                heading: 'What you get',
                bullets: [
                    'Single rooms or the whole house (sleeps 14)',
                    'Saltwater pool, outdoor bar and fenced backyard',
                    'Full kitchen and Wifi',
                    'Check-in 4 pm, check-out 11 am',
                ],
                paragraphs: [],
            },
        ],
        ctaHeading: 'Find your dates',
        ctaText: 'Check open dates online, or call Nora about a stay tonight.',
    },
    {
        slug: 'couples-getaway',
        updated: '2026-12-09',
        label: 'Getaway for two',
        metaTitle: 'Couples Getaway in the Sierra Foothills | The Whistle Inn, Alta CA',
        metaDescription:
            'A quiet room for two at The Whistle Inn, a Victorian farmhouse in Alta, CA: saltwater pool, garden, outdoor bar and trains rolling past. Book a single room.',
        heading: 'A getaway for two in the Sierra foothills',
        intro:
            'You don’t need a group to stay at The Whistle Inn. Book a single room in our Victorian farmhouse in Alta, California, and take the weekend slowly: a swim, a drink in the garden, a far-off whistle as a train climbs toward the pass.',
        image: '/Bedroom1.webp',
        imageAlt: 'A guest bedroom at The Whistle Inn',
        sections: [
            {
                heading: 'Pick your room',
                paragraphs: [
                    'Each room has its own name and style, from the Starlit Room to the Tree House Room. See every room, its beds and its photos on the rooms page.',
                ],
            },
            {
                heading: 'Slow days',
                paragraphs: [
                    'Swim in the saltwater pool, have a drink at the outdoor bar, and watch the trains roll by on the line over Donner Pass. Wander the old Main Street in Dutch Flat next door. In winter, the snow country of Donner Summit is just up I-80.',
                ],
            },
            {
                heading: 'Good to know',
                paragraphs: [
                    'Breakfast isn’t served, but guests share a full kitchen. Trains run day and night, so light sleepers may want earplugs.',
                ],
            },
        ],
        ctaHeading: 'Book a room for two',
        ctaText: 'Check open dates online and book your room.',
    },
    {
        slug: 'holiday-stays',
        updated: '2026-12-08',
        label: 'Holiday stays',
        metaTitle: 'Christmas & New Year Group Stays, Sleeps 14 | The Whistle Inn',
        metaDescription:
            'Spend Thanksgiving, Christmas or New Year together at The Whistle Inn in Alta, CA. The whole house sleeps 14, with a full kitchen, right off I-80.',
        heading: 'Holidays together, under one roof',
        intro:
            'The holidays are when everyone wants to be in the same place. Book the whole Whistle Inn, a Victorian farmhouse in Alta, California, and the family gets five bedrooms, a full kitchen and room for up to 14, right off I-80 below Donner Summit.',
        image: '/LivingRoom.webp',
        imageAlt: 'The living room at The Whistle Inn',
        sections: [
            {
                heading: 'Room for the whole family',
                paragraphs: [
                    'Five named bedrooms, four and a half baths and a sofa bed in the living space mean nobody draws the short straw. Cook the holiday meal in the full kitchen and sit everyone down together at the dining table.',
                ],
            },
            {
                heading: 'Snow days, close by',
                paragraphs: [
                    'The snow country of Donner Summit is just up I-80, with Sugar Bowl, Boreal and Soda Springs among the resorts on the way to Truckee and Lake Tahoe. Spend the day in the snow and come back down to a warm house.',
                    'Winter storms can close I-80 over the summit. Check Caltrans QuickMap (quickmap.dot.ca.gov) before you drive, and carry chains.',
                ],
            },
            {
                heading: 'Book early',
                paragraphs: [
                    'Holiday weekends are the first dates to go. Check the calendar online, or call Nora to ask about the dates you have in mind.',
                ],
            },
        ],
        ctaHeading: 'Plan your holiday stay',
        ctaText: 'Check open dates for the whole house, or call Nora about holiday plans.',
    },
    {
        slug: 'summer-pool-weekends',
        updated: '2026-12-08',
        label: 'Summer pool weekends',
        metaTitle: 'Summer Pool Weekend Rental in Alta, CA | The Whistle Inn',
        metaDescription:
            'A private saltwater pool, outdoor bar and fenced backyard in Alta, CA. Book a room or the whole house (sleeps 14) for a summer weekend in the Sierra foothills.',
        heading: 'Summer weekends by a private saltwater pool',
        intro:
            'When the foothills heat up, the backyard at The Whistle Inn is the place to be: a saltwater pool set in natural rock and garden, an outdoor bar, and room to spread out. Book the whole house and it is all yours.',
        image: '/Poolrock.webp',
        imageAlt: 'The saltwater pool with natural rock at The Whistle Inn',
        sections: [
            {
                heading: 'The backyard',
                paragraphs: [],
                bullets: [
                    'Saltwater pool, with heating available',
                    'Outdoor bar for drinks by the water',
                    'Fenced private backyard and garden',
                    'Outdoor shower and restroom, so swimmers stay outside',
                    'Trains rolling past on the line over Donner Pass',
                ],
            },
            {
                heading: 'A weekend for the whole group',
                paragraphs: [
                    'Take the whole house for family or friends: five bedrooms, four and a half baths and room for up to 14, with a full kitchen for cookouts and long dinners. Or book a single room for a quieter weekend for two.',
                ],
            },
            {
                heading: 'Good to know',
                paragraphs: [
                    'There is no lifeguard, and children must be supervised at all times. Parties and events need Nora’s written OK first, and quiet hours are 10 pm to 10 am. Ask Nora about pool heating when you book.',
                ],
            },
        ],
        ctaHeading: 'Book your summer weekend',
        ctaText: 'Check open dates online, or call Nora about pool heating and group plans.',
    },
    {
        slug: 'things-to-do-near-alta-ca',
        updated: '2026-12-09',
        label: 'Things to do near Alta',
        metaTitle: 'Things to Do Near Alta, CA | The Whistle Inn',
        metaDescription:
            'Hike to the North Fork American River, tour Gold Rush Dutch Flat, see the Cape Horn railroad overlook in Colfax, boat Rollins Lake or ski Donner Summit.',
        heading: 'Things to do near Alta, California',
        intro:
            'Alta sits on I-80 in the Sierra foothills, between Gold Rush towns, a wild river canyon and the ski areas of Donner Summit. Here is what is close by when you stay at The Whistle Inn.',
        image: '/patio.webp',
        imageAlt: 'The patio at The Whistle Inn in Alta, California',
        sections: [
            {
                heading: 'Hike down to the North Fork American River',
                paragraphs: [
                    'The Euchre Bar Trail starts near Alta, off Casa Loma Road, and drops into the canyon of the North Fork of the American River, a designated Wild Trout river. The Forest Service rates it most difficult: it is steep, and the climb back out is the hard part. Bring plenty of water.',
                ],
            },
            {
                heading: 'Gold Rush history in Dutch Flat',
                paragraphs: [
                    'Next door to Alta, Dutch Flat’s Main Street is a historic district on the National Register of Historic Places. The Golden Drift Museum there covers mining, the railroad and the area’s Chinese history, including a hands-on hydraulic mining exhibit. It keeps seasonal weekend hours, so check with Placer County Museums before you go.',
                ],
            },
            {
                heading: 'Railroad history in Colfax',
                paragraphs: [
                    'Down I-80 in Colfax, the restored 1905 Southern Pacific passenger depot is home to the Colfax Heritage Museum. Just outside town on Highway 174, the Cape Horn overlook looks across the canyon to where the first transcontinental railroad was cut into the cliffs high above the North Fork American River. Trains still run that route today, the same line that passes the inn.',
                ],
            },
            {
                heading: 'Lakes, snow and more',
                paragraphs: [],
                bullets: [
                    'Rollins Lake, off Highway 174 near Colfax: boating and lakeside campgrounds',
                    'Donner Summit ski areas, straight up I-80: see our guide to ski resorts near Alta',
                    'Train watching from the inn’s own backyard: see our train watching guide',
                    'Gold panning on the local rivers: see our gold prospecting guide for where you can and can’t dig',
                ],
            },
        ],
        ctaHeading: 'Make Alta your base',
        ctaText: 'Book a room or the whole house, and ask Nora for her favorite local spots.',
    },
];

export function getGuide(slug: string): Guide | undefined {
    return GUIDES.find(g => g.slug === slug);
}
