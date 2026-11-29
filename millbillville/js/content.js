// All the game's data in one place: ages, research, buildings, people, quests.

export const RES = {
  wood: { name: 'Wood', icon: '🪵' },
  stone: { name: 'Stone', icon: '🪨' },
  food: { name: 'Food', icon: '🌾' },
  gold: { name: 'Gold', icon: '🪙' },
  iron: { name: 'Iron', icon: '⚙️' },
  knowledge: { name: 'Knowledge', icon: '📜' },
};

export const ERAS = [
  { name: 'Age of Windmills', short: 'Medieval', icon: '🌾', blurb: 'Wheat fields, windmills and thatched dreams.' },
  { name: 'Age of Sails', short: 'Renaissance', icon: '⛵', blurb: 'Printing presses, harbours and clock towers.' },
  { name: 'Age of Steam', short: 'Industrial', icon: '🏭', blurb: 'Factories, brick streets and electric light.' },
  { name: 'Age of Flight', short: 'Modern', icon: '✈️', blurb: 'Aeroplanes, radio and glass-fronted homes.' },
  { name: 'Age of Stars', short: 'Space Age', icon: '🚀', blurb: 'Observatories, computers and a rocket to the stars.' },
];

// what you need to move on from each age (index = current age)
export const ADVANCE = [
  { techs: ['writing', 'masonry', 'riding'], pop: 15, cost: { gold: 80, knowledge: 50, food: 60 } },
  { techs: ['sailing', 'printing', 'mining'], pop: 35, villages: 3, cost: { gold: 300, knowledge: 250, iron: 60 } },
  { techs: ['steam', 'steel', 'electricity'], pop: 70, villages: 5, cost: { gold: 900, knowledge: 900, iron: 300 } },
  { techs: ['flight', 'radio', 'engines'], pop: 110, villages: 6, landmarks: 4, cost: { gold: 2200, knowledge: 2500, iron: 800 } },
];

export const TECHS = {
  writing: { era: 0, name: 'Writing', icon: '✒️', cost: { knowledge: 15, gold: 10 }, desc: 'Write ideas down so they last. Unlocks the Library.' },
  masonry: { era: 0, name: 'Masonry', icon: '🧱', cost: { knowledge: 35, stone: 40 }, desc: 'Cut stone neatly. +20% stone and unlocks the Well.' },
  riding: { era: 0, name: 'Horse Riding', icon: '🐎', cost: { knowledge: 45, food: 50 }, desc: 'Tame horses. Unlocks the Stable, where you can ride.' },
  sailing: { era: 1, name: 'Sailing', icon: '⛵', cost: { knowledge: 120, wood: 120 }, desc: 'Build boats. Unlocks the Harbour so you can sail.' },
  printing: { era: 1, name: 'Printing Press', icon: '📰', cost: { knowledge: 160, gold: 80 }, desc: 'Share books with everyone. Unlocks the Workshop.' },
  mining: { era: 1, name: 'Mining', icon: '⛏️', cost: { knowledge: 200, stone: 120 }, desc: 'Dig for iron. Unlocks the Mine, and rocks give iron.' },
  steam: { era: 2, name: 'Steam Power', icon: '🚂', cost: { knowledge: 420, iron: 120 }, desc: 'Boiling water moves machines. Unlocks the Factory.' },
  steel: { era: 2, name: 'Steel', icon: '🏗️', cost: { knowledge: 520, iron: 200 }, desc: 'Strong metal for tall buildings. Unlocks Apartments.' },
  electricity: { era: 2, name: 'Electricity', icon: '💡', cost: { knowledge: 650, gold: 300 }, desc: 'Light at the flick of a switch. Unlocks the Power Plant and University.' },
  flight: { era: 3, name: 'Flight', icon: '✈️', cost: { knowledge: 1300, iron: 400 }, desc: 'Take to the skies! Unlocks the Airfield and your own plane.' },
  radio: { era: 3, name: 'Radio', icon: '📻', cost: { knowledge: 1500, gold: 800 }, desc: 'Talk across the land. Unlocks the Radio Tower: +50% from trade routes.' },
  engines: { era: 3, name: 'Engines', icon: '🔧', cost: { knowledge: 1800, iron: 600 }, desc: 'Powerful motors and research. Unlocks the Science Lab.' },
  rocketry: { era: 4, name: 'Rocketry', icon: '🧨', cost: { knowledge: 3000, iron: 1000 }, desc: 'Fire and thrust. Unlocks the Rocket Factory.' },
  computers: { era: 4, name: 'Computers', icon: '💻', cost: { knowledge: 3500, gold: 2000 }, desc: 'Thinking machines. Unlocks the Observatory.' },
  spaceflight: { era: 4, name: 'Spaceflight', icon: '🌌', cost: { knowledge: 4500, iron: 1500, gold: 1500 }, desc: 'Plan the trip to the stars. Unlocks the Launch Pad.' },
};

export const BUILDINGS = {
  cottage: { name: 'Cottage', era: 0, cost: { wood: 25, stone: 5 }, size: [6, 6], pop: 5, desc: 'A cosy home for 5 villagers.' },
  farm: { name: 'Farm Field', era: 0, cost: { wood: 15 }, size: [10, 8], workers: 2, prod: { food: 0.5 }, desc: 'Grows wheat, veg and pumpkins.' },
  woodcutter: { name: "Woodcutter's Hut", era: 0, cost: { wood: 10, stone: 5 }, size: [6, 6], workers: 2, prod: { wood: 0.45 }, desc: 'Brings in wood from the forest.' },
  quarry: { name: 'Quarry', era: 0, cost: { wood: 30 }, size: [8, 8], workers: 3, prod: { stone: 0.35 }, desc: 'Cuts stone from the ground.' },
  windmill: { name: 'Windmill', era: 0, cost: { wood: 40, stone: 20 }, size: [6, 6], workers: 1, prod: { food: 0.3 }, boost: { food: 0.15 }, desc: 'Grinds grain into flour. +15% food from everything.' },
  market: { name: 'Market', era: 0, cost: { wood: 40, stone: 15 }, size: [8, 6], workers: 2, prod: { gold: 0.3 }, desc: 'Traders bring gold to town.' },
  library: { name: 'Library', era: 0, tech: 'writing', cost: { wood: 50, stone: 40, gold: 20 }, size: [8, 8], workers: 2, prod: { knowledge: 0.35 }, desc: 'Scholars study here and make knowledge.' },
  well: { name: 'Well', era: 0, tech: 'masonry', cost: { stone: 20 }, size: [3, 3], boost: { all: 0.03 }, desc: 'Fresh water makes everyone happier: +3% to everything.' },
  stable: { name: 'Stable', era: 0, tech: 'riding', cost: { wood: 60, food: 40 }, size: [8, 6], workers: 1, mount: true, desc: 'Keeps a horse you can ride. Talk to the horse to ride it.' },
  townhouse: { name: 'Townhouse', era: 1, cost: { wood: 60, stone: 60, gold: 25 }, size: [6, 8], pop: 12, desc: 'A tall, colourful home for 12 people.' },
  harbor: { name: 'Harbour', era: 1, tech: 'sailing', cost: { wood: 120, stone: 40 }, size: [8, 8], workers: 3, prod: { food: 0.7, gold: 0.25 }, water: true, desc: 'Fishing boats and a sailboat for you. Build it facing the water.' },
  workshop: { name: 'Workshop', era: 1, tech: 'printing', cost: { wood: 80, stone: 60, gold: 50 }, size: [8, 8], workers: 3, prod: { knowledge: 0.9 }, desc: 'Inventors tinker and print books.' },
  mine: { name: 'Mine', era: 1, tech: 'mining', cost: { wood: 100, stone: 50 }, size: [8, 8], workers: 4, prod: { iron: 0.35, gold: 0.15 }, desc: 'Digs up iron and a little gold.' },
  clocktower: { name: 'Clock Tower', era: 1, cost: { stone: 150, gold: 80 }, size: [6, 6], boost: { knowledge: 0.2 }, limit: 1, desc: 'Keeps everyone on time. +20% knowledge.' },
  apartments: { name: 'Apartments', era: 2, tech: 'steel', cost: { stone: 160, iron: 60, gold: 40 }, size: [8, 8], pop: 28, desc: 'Brick flats for 28 people.' },
  factory: { name: 'Factory', era: 2, tech: 'steam', cost: { stone: 150, iron: 100, wood: 100 }, size: [12, 10], workers: 8, prod: { iron: 1.0, gold: 0.6 }, desc: 'Steam machines make iron and goods.' },
  powerplant: { name: 'Power Plant', era: 2, tech: 'electricity', cost: { stone: 200, iron: 200 }, size: [10, 10], workers: 4, boost: { all: 0.2 }, limit: 2, desc: 'Electricity for the whole town: +20% to everything.' },
  university: { name: 'University', era: 2, tech: 'electricity', cost: { stone: 250, iron: 80, gold: 200 }, size: [10, 10], workers: 6, prod: { knowledge: 2.2 }, desc: 'Big ideas from clever students.' },
  modernhouse: { name: 'Modern House', era: 3, cost: { stone: 150, iron: 120, gold: 100 }, size: [6, 6], pop: 40, desc: 'Bright glass homes for 40 people.' },
  airfield: { name: 'Airfield', era: 3, tech: 'flight', cost: { stone: 300, iron: 250, gold: 300 }, size: [28, 12], limit: 1, desc: 'A runway and your very own biplane.' },
  radiotower: { name: 'Radio Tower', era: 3, tech: 'radio', cost: { iron: 300, gold: 200 }, size: [6, 6], boost: { trade: 0.5 }, limit: 1, desc: 'Broadcasts to every village: +50% from trade routes.' },
  lab: { name: 'Science Lab', era: 3, tech: 'engines', cost: { stone: 200, iron: 300, gold: 300 }, size: [10, 8], workers: 6, prod: { knowledge: 5 }, desc: 'Scientists in white coats make lots of knowledge.' },
  observatory: { name: 'Observatory', era: 4, tech: 'computers', cost: { stone: 400, iron: 300, gold: 600 }, size: [8, 8], workers: 4, prod: { knowledge: 8 }, desc: 'Studies the stars, and makes knowledge fast.' },
  rocketfactory: { name: 'Rocket Factory', era: 4, tech: 'rocketry', cost: { stone: 600, iron: 800, gold: 600 }, size: [12, 12], workers: 10, limit: 1, desc: 'Where rocket parts are made.' },
  launchpad: { name: 'Launch Pad', era: 4, tech: 'spaceflight', cost: { stone: 800, iron: 600, gold: 400 }, size: [14, 14], limit: 1, needs: 'rocketfactory', desc: 'Build the rocket here, part by part, then launch!' },
};

export const ROCKET_PART_COST = { iron: 600, gold: 500, knowledge: 1000 };
export const ROCKET_PARTS = ['Booster stage', 'Second stage', 'Crew capsule'];

// what each village sends you once you've helped them
export const TRADE_ROUTES = {
  gullhaven: { food: 0.5, gold: 0.3 },
  stonecrest: { stone: 0.5, iron: 0.15 },
  frostholm: { wood: 0.6, food: 0.1 },
  sunreach: { gold: 0.6 },
  amberhollow: { knowledge: 0.3, food: 0.2 },
};

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------
// look: options for makePerson. at: offset from village centre. roam: wander radius.
export const NPCS = [
  // Millbillville
  { id: 'rowan', name: 'Elder Rowan', village: 'hearthvale', at: [6, -9], roam: 4, look: { robe: true, shirt: 0x7a5a9a, pants: 0x5a4a7a, hair: 0xe8e2da, beard: true, hairStyle: 'bald', hat: 'none', skin: 1 },
    lines: ['Millbillville has always been a quiet place. But I have a feeling that is about to change.', 'Our windmills have turned for a hundred years. Imagine what the next hundred will bring!', 'Every village out there has something to teach us. Go and say hello.'] },
  { id: 'tilly', name: 'Farmer Tilly', village: 'hearthvale', at: [-30, 22], roam: 8, look: { hat: 'straw', shirt: 0xd8a43a, pants: 0x3f6fa8, overalls: true, hair: 0xb0502a, hairStyle: 'pony', skin: 0 },
    lines: ['The sheep love a pat on the head. Go on, try it!', 'Farms need two workers each, so build homes first.', 'A windmill makes every field better. Funny how that works.'] },
  { id: 'hugo', name: 'Miller Hugo', village: 'hearthvale', at: [14, 12], roam: 5, trader: true, look: { hat: 'cap', hatColor: 0x8a8a7a, shirt: 0xf2ece0, apron: 0xd8d0c0, pants: 0x6a5a4a, hair: 0x6a4a2a, beard: true, skin: 2 },
    lines: ['Flour, wood, stone. I trade it all.', 'Gold makes the world go round. Well, gold and windmills.'] },
  { id: 'pip', name: 'Pip', village: 'hearthvale', at: [-6, 6], roam: 10, kid: true, look: { hat: 'cap', hatColor: 0xc8443a, shirt: 0x3d6fa8, pants: 0x5a4a3a, hair: 0xe2c27a, scale: 0.72, skin: 0 },
    lines: ['I heard there are treasure chests hidden all over the land!', 'When I grow up I want to fly. Like a bird. Or a dragon!', 'Did you know you can swim? But boats are faster.'] },
  { id: 'marta', name: 'Baker Marta', village: 'hearthvale', at: [-14, -6], roam: 4, look: { hat: 'chef', shirt: 0xe86aa0, apron: 0xf8f8f4, pants: 0x5a4a3a, hair: 0x3a2a1a, hairStyle: 'bun', skin: 3 },
    lines: ['Fresh bread! Well, it will be once there is more flour.', 'Food keeps your town growing. No food, no new villagers.'] },
  { id: 'edwin', name: 'Guard Edwin', village: 'hearthvale', at: [0, 30], roam: 3, look: { hat: 'helmet', shirt: 0x3d5a80, pants: 0x5a5f66, cape: 0x2f6f73, skin: 4 },
    lines: ['All quiet on the road. Mostly sheep.', 'Press M to look at the map. It fills in as you explore.', 'Roads lead to every village. Follow them and you will not get lost.'] },
  // Gullhaven
  { id: 'marlo', name: 'Captain Marlo', village: 'gullhaven', at: [8, -6], roam: 5, look: { hat: 'sailor', shirt: 0xf4f4f0, stripes: 0x2b4b6f, pants: 0x2b4b6f, beard: true, hair: 0xd8d2c8, skin: 1 },
    lines: ['Ahoy! The sea gives us fish, but our nets are in tatters.', 'Sail around the coast one day. You will find islands nobody has mapped.'] },
  { id: 'nell', name: 'Fisher Nell', village: 'gullhaven', at: [-10, 8], roam: 6, look: { hat: 'beanie', hatColor: 0x2f8a8a, shirt: 0xd8a43a, pants: 0x4a5a6a, hair: 0x6a4a2a, hairStyle: 'long', skin: 2 },
    lines: ['There is an old shipwreck down on the southern beach. Spooky!', 'Stand at the water and press E to fish. Patience is the trick.'] },
  { id: 'ada', name: 'Trader Ada', village: 'gullhaven', at: [-4, -14], roam: 4, trader: true, look: { hat: 'turban', hatColor: 0x2f7fa8, shirt: 0xc8553d, pants: 0x4a3a2a, hair: 0x2a2420, skin: 4 },
    lines: ['Fish for gold, gold for wood. Everyone wins.'] },
  { id: 'kai', name: 'Kai', village: 'gullhaven', at: [14, 10], roam: 9, kid: true, look: { hat: 'none', shirt: 0xe8c04a, pants: 0x2b4b6f, hair: 0x2a2420, scale: 0.7, skin: 3 },
    lines: ['The ducks follow me everywhere!', 'Captain Marlo says the lighthouse keeper lives all alone on an island.'] },
  { id: 'odo', name: 'Keeper Odo', village: null, at: [-650, -36], roam: 3, look: { hat: 'cap', hatColor: 0x2b4b6f, shirt: 0x2b4b6f, pants: 0x3a3a3a, beard: true, hair: 0xd8d2c8, skin: 0 },
    lines: ['Visitors! Nobody comes out here.', 'Ships used to need this light. Maybe they will again.'] },
  // Stonecrest
  { id: 'bram', name: 'Foreman Bram', village: 'stonecrest', at: [6, -8], roam: 5, look: { hat: 'cap', hatColor: 0xd8a43a, shirt: 0x8a5a36, pants: 0x4a4038, beard: true, hair: 0xb0502a, skin: 1 },
    lines: ['The mountain gives us stone, but the tunnels need strong supports.', 'Up here the air is thin and the view is wonderful.'] },
  { id: 'greta', name: 'Mason Greta', village: 'stonecrest', at: [-10, 6], roam: 6, look: { hat: 'hood', hatColor: 0x6a6a7a, shirt: 0x5a6a7a, pants: 0x4a4038, hair: 0x3a2a1a, skin: 2 },
    lines: ['Skyreach Summit is the highest point in the land. Have you been?', 'Every stone in this village was carried up by hand.'] },
  { id: 'tor', name: 'Smith Tor', village: 'stonecrest', at: [12, 8], roam: 4, trader: true, look: { hat: 'none', shirt: 0x3a3530, apron: 0x6a4a30, pants: 0x4a4038, hair: 0x2a2420, hairStyle: 'bald', beard: true, skin: 3 },
    lines: ['Stone and iron, fresh from the mountain.'] },
  // Frostholm
  { id: 'sigrid', name: 'Huntress Sigrid', village: 'frostholm', at: [6, -6], roam: 6, look: { hat: 'fur', shirt: 0x6a8a9a, pants: 0x4a4038, hair: 0xe2c27a, hairStyle: 'long', scarf: 0xc8443a, skin: 0 },
    lines: ['Winter is long in Frostholm. Our stores are running low.', 'Snow pines grow tall here. Good wood, if you can carry it.'] },
  { id: 'bjorn', name: 'Old Bjorn', village: 'frostholm', at: [-8, 8], roam: 4, look: { hat: 'beanie', hatColor: 0x3d6fa8, shirt: 0x7a4e2e, pants: 0x4a4038, beard: true, beardColor: 0xe8e2da, hair: 0xe8e2da, scarf: 0x3d6fa8, skin: 1 },
    lines: ['East of here, by the sea, the rocks glow at night. Crystal Hollow, we call it.', 'Sit by the fire. Warm your toes.'] },
  { id: 'ylva', name: 'Trader Ylva', village: 'frostholm', at: [-12, -8], roam: 4, trader: true, look: { hat: 'fur', shirt: 0x8a5cc8, pants: 0x4a4038, hair: 0x2a2420, scarf: 0xf2ece0, skin: 2 },
    lines: ['Wood keeps us warm. Food keeps us happy.'] },
  // Sunreach
  { id: 'zahra', name: 'Merchant Zahra', village: 'sunreach', at: [6, -8], roam: 5, look: { hat: 'turban', hatColor: 0xd94b3d, shirt: 0xe8c04a, pants: 0x8a5a36, hair: 0x2a2420, hairStyle: 'long', skin: 4 },
    lines: ['Our caravans cross the desert, but the road needs paving stones.', 'Sunreach welcomes every traveller. Rest in the shade!'] },
  { id: 'idris', name: 'Scholar Idris', village: 'sunreach', at: [-10, 4], roam: 5, look: { hat: 'turban', hatColor: 0xf4f0e8, shirt: 0x2f7fa8, robe: true, pants: 0x2b4b6f, beard: true, hair: 0x2a2420, skin: 5 },
    lines: ['Ruins to the east hold the secrets of an old kingdom.', 'Knowledge is the only treasure that grows when you share it.'] },
  { id: 'kofi', name: 'Trader Kofi', village: 'sunreach', at: [12, 10], roam: 4, trader: true, look: { hat: 'cap', hatColor: 0x3f9a5a, shirt: 0xf4f0e8, pants: 0x8a5a36, hair: 0x2a2420, skin: 5 },
    lines: ['Best prices in the whole desert. Probably.'] },
  // Amberhollow
  { id: 'wren', name: 'Herbalist Wren', village: 'amberhollow', at: [6, -6], roam: 5, look: { hat: 'flowers', shirt: 0x5a8a4a, robe: true, pants: 0x4a6a3a, hair: 0xb0502a, hairStyle: 'long', skin: 0 },
    lines: ['Mushroom soup cures almost anything. Almost.', 'The forest is generous if you are kind to it. Trees grow back, you know.'] },
  { id: 'fenn', name: 'Ranger Fenn', village: 'amberhollow', at: [-10, 6], roam: 7, look: { hat: 'hood', hatColor: 0x4a6a3a, shirt: 0x6a7a4a, pants: 0x4a4038, hair: 0x6a4a2a, skin: 2 },
    lines: ['West of here stands the Giant Oak. Older than any village.', 'Foxes are shy. Walk slowly.'] },
  { id: 'moss', name: 'Trader Moss', village: 'amberhollow', at: [10, 10], roam: 4, trader: true, look: { hat: 'straw', shirt: 0xc9672f, pants: 0x5a4a3a, beard: true, hair: 0x6a4a2a, skin: 1 },
    lines: ['Berries, nuts, wood. All honestly gathered.'] },
  // travellers who walk the roads
  { id: 'juniper', name: 'Bard Juniper', road: 0, look: { hat: 'explorer', shirt: 0xe86aa0, pants: 0x4a3a7a, cape: 0x8a5cc8, hair: 0x3a2a1a, hairStyle: 'long', skin: 3 },
    lines: ['♪ Oh the windmills turn and the rivers run... ♪', 'I sing songs about every village I visit. Have you seen them all?', 'They say a rocket could reach the stars. What a song that would make!'] },
  { id: 'lyle', name: 'Tinker Lyle', road: 3, look: { hat: 'tophat', goggles: true, shirt: 0x8a5a36, pants: 0x4a4038, backpack: true, beard: true, hair: 0x6a4a2a, skin: 1 },
    lines: ['Gears, springs, a little steam... one day machines will do all the hard work.', 'Research new ideas at the Town Hall. Press T!'] },
  { id: 'otto', name: 'Postman Otto', road: 2, look: { hat: 'cap', hatColor: 0xc8443a, shirt: 0x3d6fa8, pants: 0x2b4b6f, backpack: true, hair: 0x2a2420, skin: 4 },
    lines: ['Letters for everyone! Well, nearly everyone.', 'Once villages trade with you, goods arrive every day.'] },
];

// What each trader buys and sells: [you give, you get]
export const TRADES = {
  hugo: [[{ food: 20 }, { gold: 12 }], [{ gold: 15 }, { wood: 20 }], [{ gold: 15 }, { stone: 15 }]],
  ada: [[{ gold: 12 }, { food: 25 }], [{ wood: 20 }, { gold: 14 }]],
  tor: [[{ gold: 15 }, { stone: 25 }], [{ gold: 30 }, { iron: 10 }]],
  ylva: [[{ gold: 15 }, { wood: 30 }], [{ food: 20 }, { gold: 15 }]],
  kofi: [[{ stone: 20 }, { gold: 18 }], [{ wood: 20 }, { gold: 18 }], [{ gold: 40 }, { knowledge: 20 }]],
  moss: [[{ gold: 10 }, { food: 25 }], [{ gold: 12 }, { wood: 25 }]],
};

// ---------------------------------------------------------------------------
// Quests. Objectives:
//   stat: a counter goes up by n since the quest started (wood_gathered, pets, chests, boat, flights, fish)
//   build: own at least n of a building
//   tech: have researched it
//   era: reach that age
//   discover: visit a village or landmark (id)
//   villages: discovered at least n villages
//   deliver: hand over resources when you return
//   launch: launch the rocket
// ---------------------------------------------------------------------------
export const QUESTS = {
  m1: { giver: 'rowan', main: true, title: 'A Helping Hand', text: 'Millbillville needs wood for new homes. Chop some trees: walk up to one and press E.', goals: [{ type: 'stat', stat: 'wood_gathered', n: 10, label: 'Chop 10 wood' }], reward: { gold: 15, knowledge: 5 }, next: 'm2',
    done: 'Splendid! Look at you, a natural woodcutter.' },
  m2: { giver: 'rowan', main: true, title: 'A Roof Overhead', text: 'New families want to move in. Press B to open the build menu and build a Cottage near the village.', goals: [{ type: 'build', what: 'cottage', n: 1, label: 'Build a Cottage' }], reward: { food: 30 }, next: 'm3',
    done: 'A lovely little home. More villagers will arrive soon.' },
  m3: { giver: 'rowan', main: true, title: 'Daily Bread', text: 'More people means more mouths to feed. Build a Farm Field.', goals: [{ type: 'build', what: 'farm', n: 1, label: 'Build a Farm Field' }], reward: { wood: 30 }, next: 'm4',
    done: 'Golden wheat as far as the eye can see. Well, nearly.' },
  m4: { giver: 'rowan', main: true, title: 'Grind and Bake', text: 'A windmill turns wheat into flour. Build one and every farm gets better.', goals: [{ type: 'build', what: 'windmill', n: 1, label: 'Build a Windmill' }], reward: { gold: 30 }, next: 'm5',
    done: 'Listen to those sails creak. Music to my ears.' },
  m5: { giver: 'rowan', main: true, title: 'Ink and Quill', text: 'Ideas are precious. Press T to open Research and discover Writing.', goals: [{ type: 'tech', what: 'writing', label: 'Research Writing' }], reward: { knowledge: 20 }, next: 'm6',
    done: 'Now build a Library and our scholars can get to work.' },
  m6: { giver: 'rowan', main: true, title: 'Hello, Neighbours', text: 'Follow the roads and visit two other villages. Gullhaven by the sea is a good start.', goals: [{ type: 'villages', n: 3, label: 'Visit 2 other villages' }], reward: { gold: 40, knowledge: 20 }, next: 'm7',
    done: 'Friends far and wide! Helping them will bring trade to Millbillville.' },
  m7: { giver: 'rowan', main: true, title: 'A New Age', text: 'Research all three Medieval ideas, grow to 15 people, then advance to the Age of Sails from the Research screen.', goals: [{ type: 'era', n: 1, label: 'Reach the Age of Sails' }], reward: { gold: 60 }, next: 'm8',
    done: 'Clock towers and printing presses! What a time to be alive.' },
  m8: { giver: 'rowan', main: true, title: 'Set Sail', text: 'Research Sailing and build a Harbour by the river or sea. Then take your boat out.', goals: [{ type: 'build', what: 'harbor', n: 1, label: 'Build a Harbour' }, { type: 'stat', stat: 'boat', n: 1, label: 'Go sailing' }], reward: { knowledge: 80 }, next: 'm9',
    done: 'The wind in your hair and the whole world to explore!' },
  m9: { giver: 'rowan', main: true, title: 'Full Steam Ahead', text: 'Grow the town and advance to the Age of Steam.', goals: [{ type: 'era', n: 2, label: 'Reach the Age of Steam' }], reward: { iron: 80 }, next: 'm10',
    done: 'Chuff chuff! Even the sheep are impressed.' },
  m10: { giver: 'rowan', main: true, title: 'Lights On', text: 'Research Electricity and build a Power Plant. No more candles!', goals: [{ type: 'tech', what: 'electricity', label: 'Research Electricity' }, { type: 'build', what: 'powerplant', n: 1, label: 'Build a Power Plant' }], reward: { gold: 200 }, next: 'm11',
    done: 'The whole town glows at night now. Beautiful.' },
  m11: { giver: 'rowan', main: true, title: 'Wings', text: 'Reach the Age of Flight, build an Airfield and take your plane for a spin.', goals: [{ type: 'era', n: 3, label: 'Reach the Age of Flight' }, { type: 'build', what: 'airfield', n: 1, label: 'Build an Airfield' }, { type: 'stat', stat: 'flights', n: 1, label: 'Fly the plane' }], reward: { knowledge: 400 }, next: 'm12',
    done: 'I saw you up there! Millbillville from the sky must look like a toy town.' },
  m12: { giver: 'rowan', main: true, title: 'Reach for the Stars', text: 'Advance to the Age of Stars. It is the last age of all.', goals: [{ type: 'era', n: 4, label: 'Reach the Age of Stars' }], reward: { gold: 500 }, next: 'm13',
    done: 'From windmills to the stars. One more step.' },
  m13: { giver: 'rowan', main: true, title: 'Liftoff!', text: 'Build the Rocket Factory and the Launch Pad, finish all three rocket parts, then launch!', goals: [{ type: 'launch', label: 'Launch the rocket' }], reward: { gold: 1000, knowledge: 1000 },
    done: 'You did it. A little village, all the way to the stars. I am so proud of you.' },

  tilly1: { giver: 'tilly', title: 'Friendly Farm', text: 'The animals get lonely. Give 3 of them a pat (walk up and press E).', goals: [{ type: 'stat', stat: 'pets', n: 3, label: 'Pet 3 animals' }], reward: { food: 30, gold: 10 }, done: 'Aww. They like you!' },
  pip1: { giver: 'pip', title: 'Treasure Hunter', text: 'Find and open 3 treasure chests. They hide all over the land!', goals: [{ type: 'stat', stat: 'chests', n: 3, label: 'Open 3 chests' }], reward: { gold: 50, knowledge: 10 }, done: 'Wow! You are the best treasure hunter ever!' },
  marlo1: { giver: 'marlo', title: 'Mending Nets', text: 'Bring 40 wood so we can fix the nets and boats. Gullhaven will send you fish and gold every day.', goals: [{ type: 'deliver', res: { wood: 40 }, label: 'Bring 40 wood' }], reward: { knowledge: 20 }, route: 'gullhaven', done: 'Fair winds! Expect a boat full of fish now and then.' },
  nell1: { giver: 'nell', title: 'The Old Wreck', text: 'Find the old shipwreck on the southern beach.', goals: [{ type: 'discover', what: 'wreck', label: 'Find The Old Wreck' }], reward: { gold: 50 }, done: 'So it is real! I always thought Kai made it up.' },
  odo1: { giver: 'odo', title: 'Light the Lamp', text: 'The lighthouse needs fuel. Bring 25 wood.', goals: [{ type: 'deliver', res: { wood: 25 }, label: 'Bring 25 wood' }], reward: { knowledge: 50 }, done: 'Look at it shine! Thank you, friend.' },
  bram1: { giver: 'bram', title: 'Strong Supports', text: 'Bring 40 wood and 20 food for the miners. In return, Stonecrest will send stone and iron.', goals: [{ type: 'deliver', res: { wood: 40, food: 20 }, label: 'Bring 40 wood and 20 food' }], reward: { knowledge: 20 }, route: 'stonecrest', done: 'Solid as a rock. Our carts will roll your way.' },
  greta1: { giver: 'greta', title: 'Top of the World', text: 'Climb to Skyreach Summit, the highest peak.', goals: [{ type: 'discover', what: 'summit', label: 'Reach Skyreach Summit' }], reward: { knowledge: 60 }, done: 'Was it windy? It is always windy.' },
  sigrid1: { giver: 'sigrid', title: 'The Long Winter', text: 'Bring 50 food to help Frostholm through the winter. We will send wood in return.', goals: [{ type: 'deliver', res: { food: 50 }, label: 'Bring 50 food' }], reward: { knowledge: 20 }, route: 'frostholm', done: 'Full bellies and warm hearts. Thank you.' },
  bjorn1: { giver: 'bjorn', title: 'Glowing Stones', text: 'Find Crystal Hollow, east by the sea.', goals: [{ type: 'discover', what: 'crystals', label: 'Find Crystal Hollow' }], reward: { knowledge: 60 }, done: 'Told you! Nobody believes old Bjorn.' },
  zahra1: { giver: 'zahra', title: 'Stones for the Caravan', text: 'Bring 40 stone to pave the caravan road. Sunreach will share its gold.', goals: [{ type: 'deliver', res: { stone: 40 }, label: 'Bring 40 stone' }], reward: { knowledge: 20 }, route: 'sunreach', done: 'Smooth roads, happy camels, rich towns!' },
  idris1: { giver: 'idris', title: 'Sands of Time', text: 'Visit the Sunstone Ruins east of here.', goals: [{ type: 'discover', what: 'ruins', label: 'Visit Sunstone Ruins' }], reward: { knowledge: 60, gold: 40 }, done: 'What did you see? Pillars? A great sun? Fascinating!' },
  wren1: { giver: 'wren', title: 'Mushroom Soup', text: 'Bring 30 food for the big soup pot. Amberhollow will share its wisdom.', goals: [{ type: 'deliver', res: { food: 30 }, label: 'Bring 30 food' }], reward: { gold: 20 }, route: 'amberhollow', done: 'Mmm. Have a bowl. And some books for the road.' },
  fenn1: { giver: 'fenn', title: 'The Giant Oak', text: 'Find the Giant Oak to the west.', goals: [{ type: 'discover', what: 'oak', label: 'Find The Giant Oak' }], reward: { wood: 50, knowledge: 30 }, done: 'Big, isn\'t it? I hug it every morning.' },
  juniper1: { giver: 'juniper', title: 'Every Village', text: 'Visit all six villages so I can write a song about you.', goals: [{ type: 'villages', n: 6, label: 'Visit the other 5 villages' }], reward: { gold: 100, knowledge: 100 }, done: '♪ They walked the land from snow to sand... ♪ It is a hit!' },
};

// tips shown on the loading screen
export const TIPS = [
  'Trees grow back after you chop them.',
  'Help other villages and they will send you goods every day.',
  'Each age unlocks new buildings. Can you reach the stars?',
  'Your town needs food to grow. Build farms and a windmill.',
  'Treasure chests hide near landmarks and on islands.',
  'Pet the sheep. It does not do much, but it is nice.',
  'At night, the windows glow and the stars come out.',
];
