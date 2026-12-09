/**
 * @file app/types/music.js
 * Normalized music ecosystem schemas, constants, languages, moods, and defaults
 * shared across server providers and client UI components.
 */

export const SUPPORTED_LANGUAGES = [
  { id: 'hindi', label: 'Hindi', nativeLabel: 'हिन्दी', glyph: 'हि', cardBg: 'linear-gradient(135deg, #1e2f4d 0%, #141e33 100%)' },
  { id: 'english', label: 'English', nativeLabel: 'English', glyph: 'Aa', cardBg: 'linear-gradient(135deg, #422b1d 0%, #261911 100%)' },
  { id: 'tamil', label: 'Tamil', nativeLabel: 'தமிழ்', glyph: 'த', cardBg: 'linear-gradient(135deg, #4a3118 0%, #2b1d0f 100%)' },
  { id: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు', glyph: 'తె', cardBg: 'linear-gradient(135deg, #27323f 0%, #171e26 100%)' },
  { id: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', glyph: 'ಕ', cardBg: 'linear-gradient(135deg, #521a20 0%, #300e12 100%)' },
  { id: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', glyph: 'മ', cardBg: 'linear-gradient(135deg, #3b1e38 0%, #241122 100%)' },
  { id: 'marathi', label: 'Marathi', nativeLabel: 'मराठी', glyph: 'म', cardBg: 'linear-gradient(135deg, #452130 0%, #29131c 100%)' },
  { id: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা', glyph: 'বা', cardBg: 'linear-gradient(135deg, #4f1d27 0%, #2e1016 100%)' },
  { id: 'punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', glyph: 'ਪ', cardBg: 'linear-gradient(135deg, #163c2a 0%, #0d2419 100%)' },
  { id: 'gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', glyph: 'ગુ', cardBg: 'linear-gradient(135deg, #282a45 0%, #171829 100%)' },
  { id: 'odia', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', glyph: 'ଓ', cardBg: 'linear-gradient(135deg, #16363b 0%, #0d2124 100%)' },
  { id: 'spanish', label: 'Spanish', nativeLabel: 'Español', glyph: 'Ñ', cardBg: 'linear-gradient(135deg, #52281a 0%, #30160f 100%)' },
  { id: 'korean', label: 'Korean', nativeLabel: '한국어', glyph: '한', cardBg: 'linear-gradient(135deg, #2f234a 0%, #1b142c 100%)' },
  { id: 'japanese', label: 'Japanese', nativeLabel: '日本語', glyph: 'あ', cardBg: 'linear-gradient(135deg, #212e4c 0%, #131b2e 100%)' },
  { id: 'french', label: 'French', nativeLabel: 'Français', glyph: 'Fr', cardBg: 'linear-gradient(135deg, #2f3b25 0%, #1b2215 100%)' },
  { id: 'arabic', label: 'Arabic', nativeLabel: 'العربية', glyph: 'ع', cardBg: 'linear-gradient(135deg, #45341a 0%, #281e0f 100%)' },
  { id: 'portuguese', label: 'Portuguese', nativeLabel: 'Português', glyph: 'Pt', cardBg: 'linear-gradient(135deg, #183b32 0%, #0e241e 100%)' },
  { id: 'german', label: 'German', nativeLabel: 'Deutsch', glyph: 'De', cardBg: 'linear-gradient(135deg, #263140 0%, #161d26 100%)' },
];

export const MOOD_DISCOVERY_ITEMS = [
  {
    id: 'romantic',
    label: 'Romantic',
    query: 'hindi romantic hits',
    subtitle: 'Love ballads & soulful duets',
    gradient: 'from-rose-600/80 via-pink-700/70 to-indigo-950',
    accent: '#fb7185',
  },
  {
    id: 'sad',
    label: 'Sad',
    query: 'sad heartbreak hindi songs',
    subtitle: 'Melancholy & emotional acoustics',
    gradient: 'from-slate-600/80 via-blue-900/70 to-slate-950',
    accent: '#60a5fa',
  },
  {
    id: 'chill',
    label: 'Chill',
    query: 'chill indian indie acoustic',
    subtitle: 'Laid-back grooves & easy listening',
    gradient: 'from-cyan-600/80 via-teal-800/70 to-slate-950',
    accent: '#22d3ee',
  },
  {
    id: 'workout',
    label: 'Workout',
    query: 'indian workout gym pump songs',
    subtitle: 'High-BPM motivation & bass',
    gradient: 'from-amber-600/80 via-orange-700/70 to-zinc-950',
    accent: '#f59e0b',
  },
  {
    id: 'party',
    label: 'Party',
    query: 'bollywood punjabi dance party hits',
    subtitle: 'Club bangers & floor fillers',
    gradient: 'from-fuchsia-600/80 via-purple-800/70 to-slate-950',
    accent: '#e879f9',
  },
  {
    id: 'devotional',
    label: 'Devotional',
    query: 'bhajan aarti devotional songs',
    subtitle: 'Peaceful mantras & chants',
    gradient: 'from-orange-500/80 via-amber-800/70 to-stone-950',
    accent: '#fb923c',
  },
  {
    id: 'focus',
    label: 'Focus',
    query: 'indian instrumental sitar piano focus',
    subtitle: 'Instrumental clarity & calm flow',
    gradient: 'from-blue-600/80 via-indigo-800/70 to-slate-950',
    accent: '#3b82f6',
  },
  {
    id: 'travel',
    label: 'Travel',
    query: 'road trip bollywood songs',
    subtitle: 'Open road & highway soundtracks',
    gradient: 'from-emerald-600/80 via-cyan-800/70 to-slate-950',
    accent: '#34d399',
  },
  {
    id: 'lofi',
    label: 'Lo-fi',
    query: 'bollywood lofi slow reverb',
    subtitle: 'Late night slowed & warm vinyl',
    gradient: 'from-indigo-600/80 via-violet-900/70 to-slate-950',
    accent: '#818cf8',
  },
  {
    id: 'nostalgic',
    label: 'Nostalgic',
    query: '90s 2000s bollywood classics',
    subtitle: 'Timeless retro & 2000s gems',
    gradient: 'from-purple-600/80 via-indigo-900/70 to-slate-950',
    accent: '#c084fc',
  },
];

export const POPULAR_INDIAN_ARTISTS_QUERIES = [
  'Arijit Singh',
  'Shreya Ghoshal',
  'A.R. Rahman',
  'Anirudh Ravichander',
  'Pritam',
  'Sonu Nigam',
  'Armaan Malik',
  'Atif Aslam',
  'Jubin Nautiyal',
  'Sunidhi Chauhan',
  'Diljit Dosanjh',
  'Badshah',
  'Neha Kakkar',
  'KK',
  'Darshan Raval',
  'Sid Sriram',
  'Vishal-Shekhar',
  'Alka Yagnik',
  'Udit Narayan',
  'Yo Yo Honey Singh',
  'AP Dhillon',
  'Sachet Tandon',
  'Shankar Mahadevan',
  'Taylor Swift',
];

export const LANGUAGE_ARTIST_QUERIES = {
  hindi: [
    'Arijit Singh',
    'Shreya Ghoshal',
    'Pritam',
    'Jubin Nautiyal',
    'Armaan Malik',
    'Sonu Nigam',
    'Neha Kakkar',
    'Atif Aslam',
    'KK',
    'Darshan Raval',
    'Vishal-Shekhar',
    'Sunidhi Chauhan',
    'Alka Yagnik',
    'Udit Narayan',
    'Sachet Tandon',
    'Badshah',
    'A.R. Rahman',
    'Yo Yo Honey Singh',
    'Mohit Chauhan',
    'Amit Trivedi',
  ],
  bengali: [
    'Arijit Singh',
    'Shreya Ghoshal',
    'Anupam Roy',
    'Nachiketa Chakraborty',
    'Rupam Islam',
    'Monali Thakur',
    'Lagnajita Chakraborty',
    'Iman Chakraborty',
    'Babul Supriyo',
    'Kumar Sanu',
    'Kishore Kumar',
    'Asha Bhosle',
    'Manna Dey',
    'Srikanto Acharya',
    'Somlata Acharyya Chowdhury',
    'Anjan Dutt',
    'Silajit Majumder',
    'Jeet Gannguli',
    'Pritam',
    'Armaan Malik',
  ],
  punjabi: [
    'Diljit Dosanjh',
    'AP Dhillon',
    'Sidhu Moose Wala',
    'Karan Aujla',
    'Guru Randhawa',
    'Harrdy Sandhu',
    'B Praak',
    'Jass Manak',
    'Ammy Virk',
    'Shubh',
    'Badshah',
    'Yo Yo Honey Singh',
    'Parmish Verma',
    'Gippy Grewal',
    'Sunanda Sharma',
    'Nimrat Khaira',
    'Garry Sandhu',
    'Satinder Sartaaj',
    'Mankirt Aulakh',
    'Arijit Singh',
  ],
  tamil: [
    'Anirudh Ravichander',
    'A.R. Rahman',
    'Sid Sriram',
    'Yuvan Shankar Raja',
    'Harris Jayaraj',
    'Ilaiyaraaja',
    'S.P. Balasubrahmanyam',
    'K.S. Chithra',
    'Shreya Ghoshal',
    'Chinmayi',
    'G.V. Prakash Kumar',
    'Santhosh Narayanan',
    'Dhanush',
    'Karthik',
    'Pradeep Kumar',
    'Shankar Mahadevan',
    'Vijay Antony',
    'Hiphop Tamizha',
    'Haricharan',
    'Jonita Gandhi',
  ],
  telugu: [
    'Sid Sriram',
    'Devi Sri Prasad',
    'Thaman S',
    'A.R. Rahman',
    'Anirudh Ravichander',
    'M.M. Keeravani',
    'S.P. Balasubrahmanyam',
    'Shreya Ghoshal',
    'Armaan Malik',
    'Anurag Kulkarni',
    'Ram Miriyala',
    'Sunitha',
    'K.S. Chithra',
    'Karthik',
    'Haricharan',
    'Hesham Abdul Wahab',
    'Mangli',
    'Geetha Madhuri',
    'Jubin Nautiyal',
    'Arijit Singh',
  ],
  english: [
    'Taylor Swift',
    'The Weeknd',
    'Ed Sheeran',
    'Ariana Grande',
    'Justin Bieber',
    'Billie Eilish',
    'Dua Lipa',
    'Coldplay',
    'Imagine Dragons',
    'Drake',
    'Post Malone',
    'Bruno Mars',
    'Sabrina Carpenter',
    'Shawn Mendes',
    'Charlie Puth',
    'Alan Walker',
    'Maroon 5',
    'Adele',
    'Rihanna',
    'Sia',
  ],
  marathi: [
    'Ajay-Atul',
    'Shreya Ghoshal',
    'Avadhoot Gupte',
    'Sonu Nigam',
    'Aarya Ambekar',
    'Vaishali Samant',
    'Swapnil Bandodkar',
    'Bela Shende',
    'Adarsh Shinde',
    'Suresh Wadkar',
  ],
  malayalam: [
    'K.J. Yesudas',
    'K.S. Chithra',
    'Vineeth Sreenivasan',
    'Vijay Yesudas',
    'Sithara Krishnakumar',
    'Shreya Ghoshal',
    'Hesham Abdul Wahab',
    'Sushin Shyam',
    'Haricharan',
    'Sid Sriram',
  ],
  kannada: [
    'Sonu Nigam',
    'Vijay Prakash',
    'Sanjith Hegde',
    'Rajesh Krishnan',
    'Ananya Bhat',
    'Shreya Ghoshal',
    'Armaan Malik',
    'Arjun Janya',
    'Chandan Shetty',
    'Raghu Dixit',
  ],
  gujarati: [
    'Jignesh Kaviraj',
    'Kinjal Dave',
    'Geeta Rabari',
    'Kirtidan Gadhvi',
    'Aditya Gadhvi',
    'Aishwarya Majmudar',
    'Darshan Raval',
    'Sachin-Jigar',
    'Osman Mir',
    'Parthiv Gohil',
  ],
  odia: [
    'Humane Sagar',
    'Aseema Panda',
    'Mantu Chhuria',
    'Ira Mohanty',
    'Swayam Padhi',
    'Diptirekha Padhi',
    'Kuldeep Pattanaik',
    'Ananya Sritam Nanda',
    'Sricharan Mohanty',
    'Tarique Aziz',
  ],
  spanish: ['Bad Bunny', 'Shakira', 'J Balvin', 'Karol G', 'Daddy Yankee', 'Rosalía', 'Maluma', 'Enrique Iglesias', 'Rauw Alejandro', 'Luis Fonsi'],
  korean: ['BTS', 'BLACKPINK', 'Jung Kook', 'IU', 'NewJeans', 'Stray Kids', 'TWICE', 'EXO', 'SEVENTEEN', 'aespa'],
  japanese: ['YOASOBI', 'Kenshi Yonezu', 'Ado', 'LiSA', 'Official HIGE DANdism', 'RADWIMPS', 'Fujii Kaze', 'Aimer', 'King Gnu', 'Eve'],
  french: ['Stromae', 'Indila', 'Aya Nakamura', 'Gims', 'Zaz', 'Angèle', 'Daft Punk', 'David Guetta', 'Louane', 'Soprano'],
  arabic: ['Amr Diab', 'Nancy Ajram', 'Elissa', 'Tamer Hosny', 'Sherine', 'Kadim Al Sahir', 'Fairouz', 'Saad Lamjarred', 'Hussain Al Jassmi', 'Assala'],
  portuguese: ['Anitta', 'Alok', 'Gusttavo Lima', 'Marília Mendonça', 'Luan Santana', 'Jão', 'Ludmilla', 'Ivete Sangalo', 'Henrique & Juliano', 'Zé Neto & Cristiano'],
  german: ['Rammstein', 'Apache 207', 'Cro', 'Kontra K', 'Robin Schulz', 'Zedd', 'Mark Forster', 'Helene Fischer', 'Capital Bra', 'Peter Fox'],
};

export const DEFAULT_MUSIC_SETTINGS = {
  artworkSource: 'jiosaavn', // 'jiosaavn' | 'itunes'
  preferredLanguage: 'hindi',
  defaultShuffle: false,
  defaultRepeat: 'off', // 'off' | 'all' | 'one'
  autoplayQueue: true,
  audioQuality: '320kbps', // '320kbps' | '160kbps' | '96kbps'
  miniPlayerMode: 'bar', // 'bar' | 'floating'
  lyricsFontSize: 'md', // 'sm' | 'md' | 'lg'
  lyricsAutoScroll: true,
  preferItunesPreviewFallback: true,
};

/**
 * @typedef {Object} ArtworkSet
 * @property {string} small
 * @property {string} medium
 * @property {string} large
 * @property {'jiosaavn'|'itunes'|'fallback'} source
 */

/**
 * @typedef {Object} NormalizedArtistRef
 * @property {string} id
 * @property {string} name
 * @property {string} [image]
 * @property {string} [url]
 * @property {'jiosaavn'|'itunes'} provider
 */

/**
 * @typedef {Object} NormalizedSong
 * @property {string} id
 * @property {'jiosaavn'|'itunes'} provider
 * @property {string} [isrc]
 * @property {string} title
 * @property {string} subtitle
 * @property {string} albumId
 * @property {string} albumName
 * @property {string} primaryArtistsText
 * @property {NormalizedArtistRef[]} artists
 * @property {number} durationSec
 * @property {string} language
 * @property {string} releaseDate
 * @property {string} year
 * @property {string} genre
 * @property {string} label
 * @property {boolean} explicit
 * @property {boolean} hasLyrics
 * @property {string} image
 * @property {ArtworkSet} [artwork]
 * @property {string} streamUrl
 * @property {Record<string, string>} [streamUrlsByQuality]
 * @property {string} [itunesPreviewUrl]
 * @property {boolean} isPreviewOnly
 * @property {string} [itunesTrackId]
 * @property {string} [itunesTrackViewUrl]
 * @property {string} [permaUrl]
 * @property {number} [playCount]
 * @property {boolean} [rightsClearedDownload]
 * @property {string} [customMediaUrl]
 */
