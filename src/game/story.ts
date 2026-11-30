// Story content. Every note is labelled: 'history' = documented / widely accepted scholarship,
// 'story' = invented for this game. Keep historical claims conservative.

export type NoteKind = 'history' | 'story';
export interface Note { kind: NoteKind; title: string; text: string }

export const OBJECTIVES: Record<string, string> = {
  walk: 'Pass through the Sun Gate. Someone is waiting for you on the trail.',
  meet: 'Talk to Killa, your guide to Machu Picchu.',
  gold: 'Follow the trail and the gold coins down to the carved doorway below the terraces.',
  puzzle: 'You found the carved doorway! Examine the turning stones in front of it.',
  chamber: 'The way is open. Enter the hidden chamber.',
  explore: 'Explore freely. Discover every landmark of Machu Picchu.',
  // Milestone E: the four-puzzle adventure
  p2go: 'Follow the new trail of gold to the Temple of the Three Windows, beside the Sacred Plaza.',
  p2: 'Read the three clue stones around the Sacred Plaza, then set the carved window stones.',
  p3go: 'Follow the gold north to the Intihuatana and climb its steps.',
  p3: 'Turn the sun until the Intihuatana\'s shadow touches its three marked stones, in order.',
  p4go: 'Follow the gold down to the Temple of the Condor, in the eastern part of the city.',
  p4: 'Return the llama, the moon and the sun to the three niches beside the Temple of the Condor.',
  p4in: 'The condor has opened its way. Go down the stairway beside its head stone.',
  complete: 'Adventure complete! Explore freely and look for the remaining hidden coins.',
};

/** Objectives that belong to each puzzle (navigation, beacon, Killa's whereabouts). */
export const STAGE_OF: Record<string, number> = {
  walk: 1, meet: 1, gold: 1, puzzle: 1, chamber: 1, explore: 2,
  p2go: 2, p2: 2, p3go: 3, p3: 3, p4go: 4, p4: 4, p4in: 4, complete: 5,
};

/** Landmark notes keyed by ZONES name. */
export const LANDMARK_NOTES: Record<string, Note> = {
  'Inti Punku · The Sun Gate': { kind: 'history', title: 'Inti Punku', text: 'The "Sun Gate" is a stone gateway on the ridge above Machu Picchu where the Inca Trail from the south-east reaches the site. It probably served as a controlled entrance.' },
  'The Inca Trail': { kind: 'history', title: 'The Inca road', text: 'The Inca built a road network (Qhapaq Ñan) of tens of thousands of kilometres. The stretch to Machu Picchu is paved with stone and includes stairways cut into the mountainside.' },
  'The Guardhouse': { kind: 'history', title: 'The Guardhouse', text: 'A small thatched building, reconstructed in modern times, overlooks the site from the upper agricultural terraces. Nearby is a carved stone often called the "Funerary Rock".' },
  'Agricultural Terraces': { kind: 'history', title: 'Agricultural terraces', text: 'Terraces held soil on steep slopes, controlled erosion and drained heavy rain through layered stone and gravel fill. Crops such as maize and potatoes were grown in the Andes.' },
  'Main Plaza': { kind: 'history', title: 'Main Plaza', text: 'A large open lawn divides the site into an upper sector (often called hanan) and a lower sector (hurin).' },
  'Temple of the Sun': { kind: 'history', title: 'Temple of the Sun', text: 'A curved tower of finely fitted stone built over a rock outcrop. One of its windows is widely reported to align with sunrise at the June solstice.' },
  'Sacred Plaza': { kind: 'history', title: 'Sacred Plaza', text: 'Surrounded by the Main Temple and the Temple of the Three Windows, built with large polished blocks fitted without mortar.' },
  'Intihuatana': { kind: 'history', title: 'Intihuatana', text: 'A carved granite stone on a stepped hill. The name is often translated "hitching post of the sun"; its exact purpose is still debated.' },
  'Temple of the Condor': { kind: 'history', title: 'Temple of the Condor', text: 'Natural rock formations here are commonly interpreted as the outstretched wings of a condor, with a carved stone on the ground as its head.' },
  'Sacred Rock': { kind: 'history', title: 'Sacred Rock', text: 'A large flat stone at the north end of the site, set in front of the mountains, flanked by two three-walled halls (wayronas).' },
  'Eastern Residential Sector': { kind: 'history', title: 'Residential sector', text: 'Groups of houses around small courtyards. Ordinary walls used fieldstone set in clay mortar; the finest fitted masonry was reserved for important buildings.' },
  'The Carved Doorway': { kind: 'story', title: 'The Carved Doorway', text: 'A sealed doorway with a golden sun, guarded by three turning stones. The doorway, its decorations and the stones are invented for the game.' },
  'The Hidden Chamber': { kind: 'story', title: 'The Hidden Chamber', text: 'This chamber and its stone mechanism are invented for the game. No such room is known at Machu Picchu.' },
  'Temple of the Three Windows': { kind: 'history', title: 'Temple of the Three Windows', text: 'A hall of large polished blocks whose east wall has three trapezoidal windows looking over the Main Plaza. Some writers link the windows to the Inca origin story of Tambo Toco, a hill with three openings from which the first Inca ancestors emerged. The carved window stones in this game are invented.' },
  'The Condor\'s Hidden Chamber': { kind: 'story', title: 'The Condor\'s Chamber', text: 'This chamber, its stairway, the niche wall and the golden condor are invented for the game. Real rooms and cave-like spaces do exist beneath the rocks of the Temple of the Condor, but nothing like this is known there.' },
};

export const GENERAL_NOTES: Note[] = [
  { kind: 'history', title: 'Machu Picchu', text: 'Built in the mid-1400s, most likely as a royal estate associated with the Inca ruler Pachacuti. It was abandoned around the time of the Spanish conquest, drew international attention after Hiram Bingham\'s 1911 expedition, and became a UNESCO World Heritage Site in 1983.' },
  { kind: 'history', title: 'The three worlds', text: 'Andean cosmology is commonly described as three realms: Hanan Pacha (the upper world, associated with the condor), Kay Pacha (this world, the puma) and Uku Pacha (the inner world, the serpent).' },
  { kind: 'history', title: 'Inca stonework', text: 'Important buildings used precisely fitted blocks without mortar. Walls often lean slightly inwards and doorways and windows are trapezoidal, which helps them withstand earthquakes.' },
  { kind: 'story', title: 'The transformation', text: 'The game shows the site "coming to life" as a living settlement around 1450. The people, roofs, crops and smoke are an artistic impression, not a reconstruction of a specific day.' },
  { kind: 'story', title: 'Killa', text: 'Killa is a fictional character. Her name means "moon" in Quechua. Her legend of the hidden chamber is part of the game\'s story.' },
  { kind: 'history', title: 'Seasons south of the equator', text: 'Machu Picchu lies about 13 degrees south of the equator, so June brings the shortest days (winter) and December the longest (summer). The June solstice was celebrated by the Inca as Inti Raymi, the festival of the sun.' },
  { kind: 'history', title: 'Sun, moon and stars', text: 'The Inca honoured Inti (the sun), Mama Killa (the moon) and stars such as Chaska (Venus, the morning star). Andean peoples watched the sky closely to time planting and festivals.' },
];

/** The four puzzles of the Machu Picchu adventure (all mechanisms are invented for the game). */
export const PUZZLES = [
  { id: 'mp-turning-stones', name: 'The Turning Stones', place: 'Carved doorway below the terraces' },
  { id: 'mp-three-windows', name: 'The Window Stones', place: 'Temple of the Three Windows' },
  { id: 'mp-intihuatana', name: 'The Shadow of the Sun', place: 'Intihuatana' },
  { id: 'mp-condor', name: 'The Condor\'s Niches', place: 'Temple of the Condor' },
];

/** Collectible artefacts (all fictional). */
export const ARTEFACTS: Record<string, { name: string; text: string }> = {
  'golden-llama': { name: 'Golden Llama', text: 'A small golden llama from the hidden chamber below the terraces.' },
  'silver-moon': { name: 'Silver Moon Disc', text: 'A silver disc carved with a crescent moon, from the Temple of the Three Windows.' },
  'golden-sun': { name: 'Golden Sun Disc', text: 'A golden disc with eight rays, raised by the shadow of the Intihuatana.' },
  'golden-condor': { name: 'Golden Condor', text: 'A golden condor with outstretched wings, from the chamber beneath the Temple of the Condor.' },
};
export const ARTEFACT_ORDER = ['golden-llama', 'silver-moon', 'golden-sun', 'golden-condor'];

/** Clue stones around the Sacred Plaza: which symbol belongs in which window (I = left, seen from inside). */
export const WINDOW_CLUES: Array<{ id: string; window: number; glyph: 'star' | 'sun' | 'moon'; text: string }> = [
  { id: 'clue-star', window: 0, glyph: 'star', text: 'One notch, and the morning star.' },
  { id: 'clue-sun', window: 1, glyph: 'sun', text: 'Two notches, and the sun.' },
  { id: 'clue-moon', window: 2, glyph: 'moon', text: 'Three notches, and the moon.' },
];

// ---------------- Dialogue ----------------
// Every node's text is spoken by Killa (speech synthesis or, later, a recorded clip) and shown as a
// subtitle. Nodes without choices continue to `next` automatically when the line has been spoken.

export interface DialogueChoice { text: string; next: string | null; effect?: string }
export interface DialogueNode {
  speaker: string;
  text: string;
  choices: DialogueChoice[];
  /** continue automatically to this node (when there are no choices) */
  next?: string | null;
  /** run when the line has finished (e.g. 'transform') */
  effect?: string;
  note?: Note;
  /** optional recorded voice clip (future) */
  clip?: string;
}

const K = 'Killa';

/** Pieces shared by several conversations. */
const DIRECTIONS: Record<string, DialogueNode> = {
  way: {
    speaker: K,
    text: 'Your first adventure is waiting below. Follow this trail down to the terraces, then follow the gold coins down the great stairway.',
    choices: [], next: 'door',
  },
  door: {
    speaker: K,
    text: 'At the bottom you will find a carved doorway with a golden sun, and torches burning beside it. In front of it stand the turning stones.',
    choices: [
      { text: 'I\'m on my way!', next: null, effect: 'finishIntro' },
      { text: 'What are the turning stones?', next: 'stones' },
    ],
  },
  stones: {
    speaker: K,
    text: 'The elders say they guard a sealed chamber. The three worlds open the way: the condor above, the puma between, the serpent below.',
    choices: [{ text: 'Thank you, Killa. I\'m on my way!', next: null, effect: 'finishIntro' }],
  },
};

/** First meeting, just beyond the Sun Gate (present-day ruins, before the transformation). */
export const MEET_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'Allillanchu! Hello, traveller, and welcome to Machu Picchu. My name is Killa.',
    choices: [], next: 'ruins',
  },
  ruins: {
    speaker: K,
    text: 'Today these are quiet ruins. But I can show you this mountain as my people knew it, more than five hundred years ago.',
    choices: [], next: 'watch',
  },
  watch: {
    speaker: K,
    text: 'Look out over the city, and watch it come alive!',
    choices: [], next: 'living', effect: 'transform',
  },
  living: {
    speaker: K,
    text: 'This is Machu Picchu around the year 1450, in the time of the Inca. Smoke rises from the hearths, and maize grows on the terraces.',
    note: { kind: 'story', title: 'An artistic impression', text: 'The people, roofs, crops and smoke show the idea of a living Inca estate. They are not a reconstruction of a specific day.' },
    choices: [], next: 'way',
  },
  ...DIRECTIONS,
};

/** First meeting for older saves that had already seen the transformation. */
export const MEET_LATE_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'Allillanchu! Hello, traveller. My name is Killa. Welcome to Machu Picchu, in the time of the Inca.',
    choices: [], next: 'way',
  },
  ...DIRECTIONS,
};

/** Later conversations, before the puzzle is solved. */
export const REPEAT_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'Hello again, traveller. How can I help you?',
    choices: [
      { text: 'Where should I go?', next: 'way2' },
      { text: 'Who are you?', next: 'who' },
      { text: 'What is this place?', next: 'place' },
      { text: 'Goodbye.', next: null },
    ],
  },
  way2: {
    speaker: K,
    text: 'Go down the great stairway through the terraces, following the gold. The carved doorway with the golden sun is at the bottom, on the right.',
    choices: [
      { text: 'What are the turning stones?', next: 'mystery' },
      { text: 'Thank you.', next: null },
    ],
  },
  who: {
    speaker: K,
    text: 'I am Killa. My family tends these terraces: maize below, potatoes higher up, where the air is cold.',
    choices: [
      { text: 'What is this place?', next: 'place' },
      { text: 'Where should I go?', next: 'way2' },
      { text: 'Goodbye.', next: null },
    ],
  },
  place: {
    speaker: K,
    text: 'This is the mountain estate of the Sapa Inca. The masons are still shaping stone for the temples. You can hear their hammers from dawn.',
    note: GENERAL_NOTES[0],
    choices: [
      { text: 'Who are you?', next: 'who' },
      { text: 'Where should I go?', next: 'way2' },
      { text: 'Goodbye.', next: null },
    ],
  },
  mystery: {
    speaker: K,
    text: 'The elders tell a story. A chamber lies sealed beneath the terraces, closed by stones that turn like the sky. The three worlds open the way: the condor above, the puma between, the serpent below.',
    choices: [
      { text: 'Sounds like a legend.', next: 'legend' },
      { text: 'Thank you, Killa.', next: null },
    ],
  },
  legend: {
    speaker: K,
    text: 'Legends are maps that lost their lines. But someone has been dropping gold on the terrace stairs. Odd, for a legend.',
    choices: [{ text: 'Then I\'ll follow the gold.', next: null }],
  },
};

// ---------------- Milestone E: Killa waits ahead of the explorer at each new puzzle ----------------

const finish = (text: string): DialogueChoice => ({ text, next: null, effect: 'stationDone' });

/** At the Sacred Plaza, after the golden llama. */
export const P2_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'You found the golden llama! The elders will hardly believe it. But the mountain has more to show you.',
    choices: [], next: 'windows',
  },
  windows: {
    speaker: K,
    text: 'This is the Temple of the Three Windows. Its windows look east, towards the rising sun.',
    note: LANDMARK_NOTES['Temple of the Three Windows'],
    choices: [], next: 'task',
  },
  task: {
    speaker: K,
    text: 'In our story, each window held a carved stone: the morning star, the sun, or the moon. Three clue stones around this plaza tell which belongs where. Count their notches.',
    choices: [
      finish('I\'ll find the clue stones.'),
      { text: 'Notches?', next: 'notches' },
    ],
  },
  notches: {
    speaker: K,
    text: 'Above each window, the lintel is marked with one, two or three notches. Match each clue stone to its window, then turn the window stones.',
    choices: [finish('Thank you, Killa.')],
  },
};

/** At the foot of the Intihuatana, after the silver moon. */
export const P3_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'The silver moon! You read the windows well. Now look up.',
    choices: [], next: 'inti',
  },
  inti: {
    speaker: K,
    text: 'Above us stands the Intihuatana. People call it the hitching post of the sun. In our story, its shadow keeps the calendar.',
    note: LANDMARK_NOTES.Intihuatana,
    choices: [], next: 'task',
  },
  task: {
    speaker: K,
    text: 'Move the sun across the sky and through the seasons. Let the shadow touch the three marked stones in order: winter\'s dawn, the noon of the equal day, and then summer\'s dusk.',
    choices: [
      finish('I\'ll climb up.'),
      { text: 'Winter in June?', next: 'seasons' },
    ],
  },
  seasons: {
    speaker: K,
    text: 'Yes! Here, south of the equator, June brings the shortest days, and December the longest. The equal day falls between them, in March and September.',
    note: GENERAL_NOTES[5],
    choices: [finish('I understand. I\'m on my way.')],
  },
};

/** Beside the Temple of the Condor, after the golden sun. */
export const P4_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'The golden sun! Now you carry the llama, the moon and the sun.',
    choices: [], next: 'condor',
  },
  condor: {
    speaker: K,
    text: 'This is the Temple of the Condor. Can you see the great rock wings, and the head stone lying on the ground?',
    note: LANDMARK_NOTES['Temple of the Condor'],
    choices: [], next: 'task',
  },
  task: {
    speaker: K,
    text: 'Beside it stands a wall with three niches. Give each treasure back to the niche that bears its sign, and perhaps the condor will show you what it guards.',
    choices: [finish('Let\'s find out.')],
  },
};

/** After the golden condor: the end of the Machu Picchu adventure. */
export const END_DIALOGUE: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'The golden condor! You have done what our stories only dreamed of.',
    choices: [], next: 'thanks',
  },
  thanks: {
    speaker: K,
    text: 'Thank you, traveller. Machu Picchu has shared its secrets with you. Stay as long as you like. There may still be gold hidden around the city.',
    choices: [finish('Thank you, Killa.')],
  },
};

/** Killa's answer to "Where should I go?" for each objective. */
export const STAGE_HINTS: Record<string, string> = {
  chamber: 'The doorway is open! Go into the hidden chamber beneath the terraces.',
  p2go: 'Follow the new trail of gold across the Main Plaza and up the western steps, to the Temple of the Three Windows.',
  p2: 'Read the three clue stones around the Sacred Plaza. Then turn the window stones inside the Temple of the Three Windows.',
  p3go: 'Climb the steps of the Intihuatana, just north of the Sacred Plaza.',
  p3: 'Let the shadow touch the three marked stones: winter\'s dawn, then the noon of the equal day, then summer\'s dusk.',
  p4go: 'Go down to the Temple of the Condor, in the eastern part of the city. The gold will show you the way.',
  p4: 'Return the three treasures to the niches beside the Temple of the Condor. Each niche bears a sign.',
  p4in: 'The condor has opened its way. Go down the stairway beside its head stone.',
  complete: 'Your adventure is complete. Walk freely, and see how many hidden coins you can find.',
};

/** Later conversations once the first puzzle is behind the explorer. */
export const STAGE_REPEAT: Record<string, DialogueNode> = {
  start: {
    speaker: K,
    text: 'Hello again, traveller. How can I help you?',
    choices: [
      { text: 'Where should I go?', next: 'hint' },
      { text: 'Tell me about the treasures.', next: 'treasures' },
      { text: 'Goodbye.', next: null },
    ],
  },
  hint: { speaker: K, text: '', choices: [{ text: 'Thank you.', next: null }] },
  treasures: {
    speaker: K,
    text: 'The llama, the moon, the sun and the condor. These treasures belong to our story, not to the history books. But the Inca did make small figures of gold and silver as offerings.',
    choices: [
      { text: 'Where should I go?', next: 'hint' },
      { text: 'Goodbye.', next: null },
    ],
  },
};

export const CHECKPOINTS: Record<string, { x: number; z: number; heading: number; label: string }> = {
  sungate: { x: 159.57, z: -249.42, heading: Math.atan2(128 - 159.57, -216 + 249.42), label: 'Sun Gate' },
  guardhouse: { x: 2, z: -110, heading: 0, label: 'Guardhouse' },
  mechanism: { x: 14, z: -35.5, heading: Math.PI, label: 'Plaza' },
  chamber: { x: 14, z: -41, heading: Math.PI, label: 'Hidden Chamber' },
  windows: { x: -29.5, z: 32, heading: Math.PI / 2, label: 'Sacred Plaza' },
  inti: { x: -32, z: 47, heading: 0, label: 'Intihuatana' },
  condor: { x: 28.5, z: -12, heading: Math.PI, label: 'Temple of the Condor' },
};
