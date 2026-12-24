function bundledPhoto(slug, name, width, height, alt, id = slug) {
  return {
    id, name, alt, width, height,
    source: './assets/photos/' + slug + '.webp',
    thumbnail: './assets/photos/thumbs/' + slug + '.webp',
  }
}

export const starterPhotos = [
  // The original four IDs are used in saved puzzles.
  bundledPhoto('garden-patrol', 'Garden patrol', 1680, 1260,
    'Black-and-white cat in a garden with pink flowers', 'garden'),
  bundledPhoto('blue-blanket', 'Blue blanket', 720, 540,
    'Black-and-white cat resting on a bright blue blanket', 'blue'),
  bundledPhoto('afternoon-nap', 'Afternoon nap', 1680, 1260,
    'Fluffy cat curled up asleep on a blue cushion', 'nap'),
  bundledPhoto('armchair-lounge', 'The armchair', 1680, 952,
    'Black-and-white cat lounging across a dark chair', 'armchair'),
  bundledPhoto('shopping-bag-lookout', 'Shopping bag lookout', 945, 1680,
    'Black-and-white cat sitting among shopping bags'),
  bundledPhoto('duvet-den', 'Duvet den', 1680, 1260,
    'Cat nestled in a rumpled blue duvet'),
  bundledPhoto('snow-at-sundown', 'Snow at sundown', 1680, 945,
    'Snow-covered slopes and scattered trees in pink evening light'),
  bundledPhoto('sunlit-meadow', 'Sunlit meadow', 1680, 1265,
    'Sunlight breaking over a mountain ridge and a meadow of yellow flowers'),
  bundledPhoto('mountain-afterglow', 'Mountain afterglow', 1680, 1265,
    'Pink and orange sky over a dark mountain ridge and a wildflower meadow'),
  bundledPhoto('valley-launch', 'Valley launch', 1680, 1265,
    'Red hang glider at a clearing overlooking a mountain valley'),
  bundledPhoto('red-wing', 'Red wing', 1260, 1680,
    'Person holding a red hang glider on a grassy slope'),
  bundledPhoto('rockside-frog', 'Rockside frog', 1680, 1260,
    'Golden brown frog perched on a gray rock'),
  bundledPhoto('above-the-clouds', 'Above the clouds', 1680, 945,
    'Wooden launch ramp above a valley filled with clouds'),
]

// Each Full HD crop links to its original CC0 source in the photo picker.
const commons = id => 'https://commons.wikimedia.org/?curid=' + id
const met = id => 'https://www.metmuseum.org/art/collection/search/' + id

function bankPhoto(slug, name, alt, author, creditUrl) {
  return { ...bundledPhoto(slug, name, 1920, 1080, alt), author, creditUrl }
}

export const imageBank = [
  bankPhoto('neuschwanstein', 'Neuschwanstein Castle',
    'White castle towers against a wooded mountainside in Bavaria', 'Wilfredo Rodríguez', commons(145478855)),
  bankPhoto('red-panda', 'Red panda',
    'A red panda perched on a mossy branch with its striped tail stretched out', 'Mathias Appel', commons(53194723)),
  bankPhoto('rio', 'Sunset in Rio',
    'Sunbeams crossing the mountains and a bay full of boats in Rio de Janeiro', 'Wilfredo Rodríguez', commons(134699719)),
  bankPhoto('lotus', 'Pink lotus',
    'Bright pink lotus petals above deep green leaves', 'Hong Zhang', commons(46646340)),
  bankPhoto('quebec', 'Autumn in Québec',
    'A red-roofed cottage surrounded by orange maple leaves', 'Wilfredo Rodríguez', commons(123933333)),
  bankPhoto('drymona', 'Drymona Falls',
    'A narrow waterfall tumbling into a rock pool on the island of Euboea', 'Jebulon', commons(50619599)),
  bankPhoto('victoria-harbour', 'Victoria Harbour',
    'Golden lights in the skyscrapers along the Hong Kong waterfront', 'Wilfredo Rodríguez', commons(36018638)),
  bankPhoto('loddebo', 'Loddebo jetty',
    'A red fishing hut and small boats by the water in Sweden', 'W.carter', commons(79412457)),
  bankPhoto('grand-canyon', 'Grand Canyon',
    'The last sunlight on the red cliffs of the Grand Canyon', 'Mgimelfarb', commons(138088856)),
  bankPhoto('tuileries', 'Tuileries Garden',
    'The Pavillon de Flore behind green lawns and autumn trees in Paris', 'Ali Sabbagh', commons(84033428)),
  bankPhoto('iguana', 'Island iguana',
    'A close view of an iguana’s eye and patterned scales on Margarita Island', 'Wilfredo Rodríguez', commons(32293334)),
  bankPhoto('bir-hakeim', 'Evening on the Seine',
    'The illuminated Bir-Hakeim bridge over the Seine at dusk', 'Pierre Blaché', commons(107257781)),
  bankPhoto('wheat-field', 'Wheat Field with Cypresses',
    'Golden wheat and dark cypresses under a swirling blue sky', 'Vincent van Gogh', met(436535)),
  bankPhoto('san-marco', 'Piazza San Marco',
    'The bell tower and arcades of a busy square in Venice', 'Canaletto', met(435839)),
  bankPhoto('great-wave', 'The Great Wave',
    'A curling wave above boats with Mount Fuji in the distance', 'Katsushika Hokusai', met(45434)),
  bankPhoto('andes', 'Heart of the Andes',
    'A waterfall in a sunlit valley below distant snowy peaks', 'Frederic Edwin Church', met(10481)),
]
