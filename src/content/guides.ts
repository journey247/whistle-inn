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
};

export const GUIDES: Guide[] = [
    {
        slug: 'i-80-road-closure-lodging',
        updated: '2026-12-04',
        label: 'I-80 closed? Stay the night',
        metaTitle: 'I-80 Closed? Lodging in Alta, CA | The Whistle Inn',
        metaDescription:
            'Stuck by an I-80 closure or chain controls over Donner Summit? The Whistle Inn in Alta, CA, right off I-80, has rooms and a whole house that sleeps 14.',
        heading: 'I-80 closed over Donner Summit? Stay with us tonight',
        intro:
            'Winter storms close Interstate 80 over Donner Summit, and when they do, traffic backs up through the foothills. The Whistle Inn sits right off I-80 in Alta, California, so instead of waiting it out in the car you can have a warm bed, a full kitchen and Wifi while the road crews do their work.',
        image: '/Exterior.webp',
        imageAlt: 'The Whistle Inn, a Victorian farmhouse in Alta, California',
        sections: [
            {
                heading: 'Need a room tonight?',
                paragraphs: [
                    'Call Nora. She can tell you right away what is open tonight, whether that is a single room for two or the whole house for a carload of skiers.',
                ],
            },
            {
                heading: 'Heading up to ski or ride',
                paragraphs: [
                    'I-80 is the road to the Donner Summit resorts, including Sugar Bowl, Boreal and Soda Springs, and on to Truckee and Lake Tahoe. Staying in Alta lets you wait out a storm closure close to the summit and drive up as soon as the road reopens.',
                    'Groups and families can book the whole house: it sleeps up to 14, with a full kitchen for big breakfasts before an early start.',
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
        ctaHeading: 'Get off the road',
        ctaText: 'Check open dates online, or call Nora about tonight.',
    },
    {
        slug: 'ski-resorts-near-alta-ca',
        updated: '2026-12-04',
        label: 'Ski resorts near Alta',
        metaTitle: 'Ski Resorts Near Alta, CA | Lodging on I-80 | The Whistle Inn',
        metaDescription:
            'Stay in Alta, CA on I-80 below Donner Summit, on the way to Sugar Bowl, Boreal, Soda Springs, Donner Ski Ranch, Royal Gorge and the Truckee and Tahoe resorts.',
        heading: 'Ski resorts near Alta, California',
        intro:
            'The Whistle Inn is in Alta, on I-80 in the foothills below Donner Summit. Head east and you reach the Donner Summit ski areas, then Truckee and Lake Tahoe beyond. Stay with us for lower-elevation lodging, room for the whole group, and a place to wait out a storm closure.',
        image: '/Exterior.webp',
        imageAlt: 'The Whistle Inn in Alta, California, on the way to Donner Summit',
        sections: [
            {
                heading: 'On Donner Summit, straight up I-80',
                paragraphs: ['The nearest resorts sit right on or just off I-80 at the summit:'],
                bullets: [
                    'Sugar Bowl',
                    'Boreal Mountain',
                    'Soda Springs Mountain Resort, a favorite for beginners, kids and tubing',
                    'Donner Ski Ranch',
                    'Royal Gorge, for cross-country skiing',
                ],
            },
            {
                heading: 'Further on: Truckee and Lake Tahoe',
                paragraphs: ['Keep going over the summit to reach the bigger Tahoe resorts:'],
                bullets: ['Tahoe Donner', 'Northstar California', 'Palisades Tahoe'],
            },
            {
                heading: 'Why stay in Alta',
                paragraphs: [
                    'The whole house sleeps up to 14, with a full kitchen for packing lunches and cooking big dinners after a day on the mountain. When a storm closes the summit, you are already off the road and close enough to drive up as soon as it reopens.',
                    'Drive times change a lot with snow, chain controls and closures. Check Caltrans QuickMap (quickmap.dot.ca.gov) before you go, and carry chains.',
                ],
            },
        ],
        ctaHeading: 'Book your ski trip',
        ctaText: 'Take the whole house for the crew, or a room for two.',
    },
    {
        slug: 'train-watching',
        updated: '2026-12-04',
        label: 'Trackside train watching',
        metaTitle: 'Trackside Lodging for Train Lovers | The Whistle Inn, Alta CA',
        metaDescription:
            'Stay beside the historic Donner Pass railroad in Alta, CA. The Whistle Inn has a trackside view of passing freight and passenger trains. Rooms or the whole house.',
        heading: 'A trackside stay for train lovers',
        intro:
            'The Whistle Inn sits right alongside the railroad that climbs over Donner Pass, on the route of the first transcontinental railroad. From the property you have a front-row view of the trains rolling through the Sierra foothills.',
        image: '/balcony.webp',
        imageAlt: 'View from the balcony at The Whistle Inn',
        sections: [
            {
                heading: 'What you will see',
                paragraphs: [
                    'This is a working main line. Freight trains pass regularly, and Amtrak’s California Zephyr uses the same route over the Sierra. Bring a camera: the house and yard make it easy to catch trains without leaving the property.',
                ],
            },
            {
                heading: 'A railroad name for a railroad house',
                paragraphs: [
                    'The inn is named for the whistles you will hear, and the rooms carry the theme: the Conductors Suite, the Brakeman and the Train Room among them.',
                ],
            },
            {
                heading: 'Good to know',
                paragraphs: [
                    'Trains run day and night, and you will hear them. Most guests love it. If you are a light sleeper, pack earplugs.',
                ],
            },
        ],
        ctaHeading: 'Book your trackside stay',
        ctaText: 'Book a single room or take the whole house for your group.',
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
        updated: '2026-12-08',
        label: 'Whole house for groups',
        metaTitle: 'Large Group Lodging Sleeps 14 | The Whistle Inn, Alta CA',
        metaDescription:
            'Book the whole Whistle Inn in Alta, CA: 5 bedrooms, 4.5 baths, sleeps 14, full kitchen, saltwater pool and fenced backyard. Family reunions, ski crews, retreats.',
        heading: 'A whole house for your group, sleeps 14',
        intro:
            'Getting a big group under one roof is hard in the Sierra foothills. Book the whole Whistle Inn and you get five bedrooms, four and a half baths and room for up to 14, right off I-80 in Alta, California.',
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
                    'Birthday weekends and milestone celebrations',
                    'Friends’ getaways and small retreats',
                ],
                paragraphs: [],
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
        updated: '2026-12-08',
        label: 'Getaway for two',
        metaTitle: 'Couples Getaway in the Sierra Foothills | The Whistle Inn, Alta CA',
        metaDescription:
            'A quiet room for two at The Whistle Inn, a Victorian farmhouse in Alta, CA: saltwater pool, garden, outdoor bar and trains rolling past. Book a single room.',
        heading: 'A getaway for two in the Sierra foothills',
        intro:
            'You don’t need a group to stay at The Whistle Inn. Book a single room in our Victorian farmhouse in Alta, California, and enjoy the pool, the garden and the trains at your own pace.',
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
                    'Swim in the saltwater pool, have a drink at the outdoor bar, and watch the trains roll by on the line over Donner Pass. In winter, the snow country of Donner Summit is just up I-80.',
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
        updated: '2026-12-08',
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
                    'Train watching from the inn’s own backyard',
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
