/** The made-up side of the demo: listeners, their playlists and their words. All names are invented handles. */
import { chance, stableInt, stablePick } from "./identity";

export interface Listener {
  key: string;
  name: string;
  city: string | null;
  countryCode: string | null;
  genres: string[];
  bio?: string;
  /** 0.3 (quiet) to 1.5 (never stops). */
  energy: number;
}

const L = (key: string, name: string, city: string | null, countryCode: string | null, genres: string, energy: number, bio?: string): Listener => ({
  key, name, city, countryCode, genres: genres.split(" "), energy, ...(bio ? { bio } : {}),
});

/** The ones with a bio and playlists of their own. */
const REGULARS: readonly Listener[] = [
  L("nightbus", "nightbus", "Hamburg", "DE", "electronic ambient triphop", 1.4, "Headphones on, last stop."),
  L("paper_lanterns", "Paper Lanterns", "Izmir", "TR", "indie folk-singer-songwriter piano", 1.2, "Small songs, big rooms."),
  L("tape_hiss_club", "Tape Hiss Club", "Glasgow", "GB", "ambient electronic soundtrack", 1.5, "If it crackles, I keep it."),
  L("marmalade_sky", "Marmalade Sky", "Porto", "PT", "indie pop disco", 1.1),
  L("kitchen_radio", "Kitchen Radio", "Adana", "TR", "jazz-blues world latin", 1.3, "Cooking first, music louder."),
  L("lowtide", "lowtide", "Brighton", "GB", "ambient piano classical", 0.9),
  L("sundaydigger", "Sunday Digger", "Rotterdam", "NL", "jazz-blues rnb-soul disco", 1.4, "Crates, coffee, repeat."),
  L("fernweh_fm", "Fernweh FM", "Leipzig", "DE", "world folk-singer-songwriter indie", 1.2, "Songs for places I have not been yet."),
  L("bassline_bakery", "Bassline Bakery", "Lyon", "FR", "house deep-house techno dance-edm", 1.3),
  L("slow_elevator", "Slow Elevator", "Osaka", "JP", "jazz-blues piano soundtrack", 1.0),
  L("gravel_and_gold", "Gravel & Gold", "Austin", "US", "rock country alternative-rock", 1.2, "Loud guitars, quiet roads."),
  L("moss_garden", "moss garden", "Bergen", "NO", "ambient classical folk-singer-songwriter", 0.8),
  L("velvet_static", "Velvet Static", "Montreal", "CA", "electronic indie alternative-rock", 1.1),
  L("loopgoblin", "loopgoblin", "Krakow", "PL", "hip-hop-rap triphop electronic", 1.5, "Will play the same four bars all day."),
  L("old_shellac", "Old Shellac", "New Orleans", "US", "jazz-blues classical world", 1.2, "Nothing newer than my grandmother."),
  L("citrus_hours", "Citrus Hours", "Valencia", "ES", "latin pop reggae", 1.0),
  L("windowseat", "window seat", "Ankara", "TR", "indie ambient soundtrack", 0.9, "Train playlists, mostly."),
  L("third_floor_left", "Third Floor Left", "Vienna", "AT", "classical piano jazz-blues", 0.9),
  L("rustbelt_radio", "Rustbelt Radio", "Cleveland", "US", "rock metal alternative-rock", 1.2),
  L("cloudberry", "cloudberry", "Oulu", "FI", "folk-singer-songwriter indie pop", 0.7),
  L("midnight_grocer", "Midnight Grocer", "Chicago", "US", "house disco hip-hop-rap", 1.3),
  L("sea_glass", "Sea Glass", "Split", "HR", "ambient world electronic", 0.8),
  L("broken_metronome", "Broken Metronome", "Gent", "BE", "jazz-blues drum-and-bass electronic", 1.1, "4/4 is a suggestion."),
  L("homework_fm", "Homework FM", "Istanbul", "TR", "hip-hop-rap ambient piano", 1.4, "Beats to miss deadlines to."),
  L("dusty_atlas", "Dusty Atlas", "Lisbon", "PT", "world latin reggae", 1.0),
  L("gentle_giants", "gentle giants", "Aarhus", "DK", "alternative-rock rock indie", 0.9),
  L("pocket_orchestra", "Pocket Orchestra", "Prague", "CZ", "classical soundtrack piano", 1.0, "Strings before breakfast."),
  L("neon_umbrella", "Neon Umbrella", "Seoul", "KR", "dance-edm electronic pop techno", 1.2),
  L("backporch", "backporch", "Asheville", "US", "country folk-singer-songwriter rock", 1.0),
  L("half_awake", "half awake", null, null, "ambient triphop electronic", 0.6),
  L("postcard_club", "Postcard Club", "Dublin", "IE", "folk-singer-songwriter pop indie", 0.8),
  L("dancefloor_dad", "Dancefloor Dad", "Utrecht", "NL", "disco house rnb-soul dance-edm", 1.1, "Two left feet, one good playlist."),
  L("static_bloom", "Static Bloom", "Melbourne", "AU", "alternative-rock electronic indie", 1.0),
  L("quiet_engine", "quiet engine", "Gothenburg", "SE", "techno electronic deep-house", 1.0),
  L("lemon_tea", "lemon tea", "Antalya", "TR", "pop rnb-soul latin", 0.7),
  L("nine_lives", "nine lives", null, "BR", "latin hip-hop-rap reggaeton", 0.9),
];

const FIRST = [
  "amber", "blue", "copper", "distant", "early", "faded", "golden", "hollow", "inky", "jade", "late", "little", "lunar", "mellow", "misty", "northern", "orange", "paper",
  "plain", "quick", "rainy", "salty", "second", "silver", "sleepy", "slow", "small", "soft", "spare", "sunny", "tall", "upper", "velvet", "warm", "wild", "winter",
] as const;
const SECOND = [
  "acorn", "antenna", "attic", "balcony", "bicycle", "cactus", "comet", "corner", "dial", "ferry", "fox", "garden", "harbor", "heron", "ladder", "lamp", "magpie", "mango",
  "meadow", "otter", "pier", "pigeon", "pine", "radio", "river", "saturday", "sparrow", "staircase", "teapot", "tram", "tulip", "turntable", "umbrella", "walnut", "whale", "willow",
] as const;
const PLACES: readonly (readonly [string, string])[] = [
  ["Istanbul", "TR"], ["Ankara", "TR"], ["Izmir", "TR"], ["Berlin", "DE"], ["Cologne", "DE"], ["Munich", "DE"], ["London", "GB"], ["Leeds", "GB"], ["Bristol", "GB"], ["Paris", "FR"],
  ["Nantes", "FR"], ["Madrid", "ES"], ["Bilbao", "ES"], ["Milan", "IT"], ["Bologna", "IT"], ["Amsterdam", "NL"], ["Warsaw", "PL"], ["Stockholm", "SE"], ["Chicago", "US"], ["Portland", "US"],
  ["Denver", "US"], ["Atlanta", "US"], ["Brooklyn", "US"], ["Toronto", "CA"], ["São Paulo", "BR"], ["Buenos Aires", "AR"], ["Mexico City", "MX"], ["Tokyo", "JP"], ["Melbourne", "AU"], ["Dublin", "IE"],
];
/** Genres that usually share listeners. */
const TASTES: readonly (readonly string[])[] = [
  ["rock", "alternative-rock", "indie", "metal"], ["electronic", "techno", "house", "deep-house", "dance-edm"], ["ambient", "piano", "classical", "soundtrack"],
  ["jazz-blues", "rnb-soul", "disco", "latin"], ["hip-hop-rap", "triphop", "trap", "rnb-soul"], ["folk-singer-songwriter", "country", "indie", "world"],
  ["reggae", "dancehall", "latin", "world"], ["audiobooks", "podcast", "spoken-word", "comedy"], ["dubstep", "drum-and-bass", "electronic", "trap"], ["soundtrack", "electronic", "triphop", "ambient"],
];
const CROWD_SIZE = 124;

/** Everybody else: most listeners on a real site have a short name, a taste and not much of a profile. */
const crowd: readonly Listener[] = Array.from({ length: CROWD_SIZE }, (_, i) => {
  const id = `crowd:${i}`;
  // Every pair of words is used at most once: 36 x 36 pairs, walked in steps.
  const first = FIRST[i % FIRST.length]!;
  const second = SECOND[(i * 7 + Math.floor(i / FIRST.length)) % SECOND.length]!;
  const taste = stablePick(`${id}:taste`, TASTES);
  const other = stablePick(`${id}:other`, TASTES);
  const place = chance(`${id}:place`) < 0.7 ? stablePick(`${id}:where`, PLACES) : null;
  return {
    key: `${first}_${second}`,
    name: stablePick(`${id}:style`, [`${first} ${second}`, `${first}${second}`, `${first[0]!.toUpperCase()}${first.slice(1)} ${second[0]!.toUpperCase()}${second.slice(1)}`, `${second}_${stableInt(`${id}:n`, 2, 99)}`]),
    city: place?.[0] ?? null,
    countryCode: place?.[1] ?? null,
    genres: [...new Set([...taste.slice(0, stableInt(`${id}:wide`, 2, 4)), other[0]!])],
    // Many quiet ones, a few busy ones.
    energy: 0.15 + 1.1 * chance(`${id}:energy`) ** 2,
  };
});

export const LISTENERS: readonly Listener[] = [...REGULARS, ...crowd];

export interface PlaylistIdea {
  key: string;
  owner: string;
  title: string;
  description: string | null;
  /** Empty: any genre of music. */
  genres: string[];
  tags: string[];
  size: number;
}

const P = (key: string, owner: string, title: string, genres: string, size: number, description: string | null = null, tags: string[] = []): PlaylistIdea => ({
  key, owner, title, description, genres: genres ? genres.split(" ") : [], tags, size,
});

/** A playlist is only made when at least `MIN_PLAYLIST_TRACKS` songs fit it. */
export const MIN_PLAYLIST_TRACKS = 5;
export const PLAYLISTS: readonly PlaylistIdea[] = [
  P("last-bus-home", "nightbus", "Last bus home", "electronic ambient triphop", 12, "For the ride back, window side.", ["night"]),
  P("rain-on-the-tent", "tape_hiss_club", "Rain on the tent", "ambient piano classical", 10, "Soft things only."),
  P("onions-and-garlic", "kitchen_radio", "Onions & garlic", "jazz-blues latin world rnb-soul", 12, "Starts when the pan is hot.", ["cooking"]),
  P("crate-no-7", "sundaydigger", "Crate no. 7", "jazz-blues rnb-soul disco hip-hop-rap", 11),
  P("before-the-first-coffee", "lowtide", "Before the first coffee", "piano classical ambient folk-singer-songwriter", 9),
  P("somewhere-else", "fernweh_fm", "Somewhere else", "world folk-singer-songwriter latin reggae", 11, "One song, one border."),
  P("warehouse-lights", "bassline_bakery", "Warehouse lights", "house deep-house techno dance-edm trance electronic", 12, null, ["club"]),
  P("gas-station-sunglasses", "gravel_and_gold", "Gas station sunglasses", "rock country alternative-rock metal", 12, "Windows down.", ["road trip"]),
  P("four-bars-all-day", "loopgoblin", "Four bars, all day", "hip-hop-rap triphop electronic", 12),
  P("grandmothers-gramophone", "old_shellac", "Grandmother's gramophone", "jazz-blues classical world", 12, "Older than all of us.", ["old"]),
  P("deadline-tomorrow", "homework_fm", "Deadline tomorrow", "ambient piano hip-hop-rap electronic classical", 14, "No words, no excuses.", ["focus"]),
  P("songs-for-small-kitchens", "paper_lanterns", "Songs for small kitchens", "indie folk-singer-songwriter pop piano", 10),
  P("credits-rolling", "pocket_orchestra", "Credits rolling", "soundtrack classical ambient piano", 10, "Imaginary films, real strings."),
  P("garage-door-open", "rustbelt_radio", "Garage door open", "rock alternative-rock metal indie", 11),
  P("window-seat-27a", "windowseat", "27A", "indie ambient soundtrack electronic", 9),
  P("two-left-feet", "dancefloor_dad", "Two left feet", "disco house dance-edm rnb-soul pop", 10),
  P("read-to-me", "half_awake", "Read to me", "audiobooks spoken-word comedy podcast", 10, "Voices for falling asleep to."),
  P("found-this-week", "marmalade_sky", "Found this week", "", 12, "New to me, maybe to you."),
  P("desert-island-shortlist", "velvet_static", "Desert island shortlist", "", 14),
  P("everything-i-hummed", "broken_metronome", "Everything I hummed in January", "", 10),
];

/** Short, friendly and about the listening: nothing that claims a fact about the artist or the recording. */
export const COMMENT_LINES: readonly string[] = [
  "This part right here", "Goosebumps", "Playing this again", "Okay, this one stays with me", "That change!", "So warm", "Third time today", "Perfect for the walk home",
  "I did not expect that turn", "My evening just got better", "Sent this to my sister", "How did I miss this one", "The ending though", "Straight into my playlist",
  "This makes the dishes go faster", "Found my new morning song", "Headphones on for this one", "I keep coming back to this bit", "Love the mood", "Smiling like an idiot on the tram",
  "Somebody put this in a film", "Came back for this exact second", "Two minutes in and already saved", "My cat approves", "On repeat since breakfast", "Who else is here on a Sunday",
  "This should be much longer", "Instant favourite", "Well, there goes my productivity", "Needed this today",
];
/** Lines that only fit some genres. They are mixed with the ones above. */
const GENRE_LINES: readonly { genres: readonly string[]; lines: readonly string[] }[] = [
  { genres: ["rock", "alternative-rock", "metal", "indie"], lines: ["Turned it up, no regrets", "Those guitars", "The chorus hits every time", "Windows down for this", "Air drums on the bus again", "That riff lives in my head now", "Louder, please"] },
  { genres: ["electronic", "techno", "house", "deep-house", "dance-edm", "dubstep", "drum-and-bass", "trance", "disco", "trap"], lines: ["That bassline", "The build-up here", "Made the whole kitchen dance", "This needs a bigger room", "Feet moving, still at my desk", "When the beat comes back in", "Synth heaven"] },
  { genres: ["classical", "piano"], lines: ["Such a light touch", "I stopped working just to listen", "This phrase, every time", "So clear and calm", "The quiet before this bar", "Beautifully played", "Listening with my eyes closed"] },
  { genres: ["ambient", "soundtrack"], lines: ["Floating", "My whole flat got quieter", "Good rain music", "I can see the scene", "Wrote a whole page to this", "Like a long breath out", "Where does this take you?"] },
  { genres: ["jazz-blues", "rnb-soul"], lines: ["That swing", "Finger snapping alone in my room", "So smooth", "The groove sits just right", "Late-night kitchen music", "What a solo"] },
  { genres: ["hip-hop-rap", "triphop"], lines: ["Head nodding the whole way", "That beat", "The flow here", "Running this one back", "Those drums", "Deadline music, thank you"] },
  { genres: ["folk-singer-songwriter", "country"], lines: ["That line got me", "Feels like a porch in August", "Singing along badly", "Those harmonies", "Simple and lovely", "Campfire list, sorted"] },
  { genres: ["world", "latin", "reggae", "dancehall", "reggaeton"], lines: ["Instant sunshine", "My shoulders are moving by themselves", "Cooking to this tonight", "That rhythm", "Summer in January", "Hips don't get a say"] },
];
export const commentLinesFor = (genre: string): readonly string[] =>
  TALK_GENRES.has(genre) ? TALK_LINES : [...COMMENT_LINES, ...GENRE_LINES.filter((group) => group.genres.includes(genre)).flatMap((group) => group.lines)];

/** Genres made of talking, which need other words. */
export const TALK_GENRES: ReadonlySet<string> = new Set(["podcast", "audiobooks", "comedy", "spoken-word"]);
export const TALK_LINES: readonly string[] = [
  "What a voice", "Listened to this on the way to work", "I had to go back and hear that again", "Fell asleep smiling", "The pacing is perfect",
  "Good company while cooking", "This part made me laugh out loud", "Saving this for a long train ride", "More of these, please", "I could listen for hours",
];
export const REPLY_LINES: readonly string[] = ["Same here", "Right?!", "Exactly this", "Yes, every time", "Glad I'm not the only one", "Now I need to hear it again"];
