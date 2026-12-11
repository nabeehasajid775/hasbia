/**
 * Curated activity ideas. `for`: who it suits (any Space can use any idea; this only
 * changes what's suggested first). `remote`: works when you're apart.
 */
export type Idea = {
  id: string;
  title: string;
  emoji: string;
  category: "cozy" | "food" | "outdoors" | "creative" | "adventure" | "games";
  for: "date" | "friends" | "any";
  remote?: boolean;
  cost: 0 | 1 | 2; // free, cheap, treat
  steps: string[];
};

export const IDEAS: Idea[] = [
  { id: "movie-fort", title: "Blanket fort movie night", emoji: "🎬", category: "cozy", for: "any", cost: 0, steps: ["Pick 2 films", "Build the fort", "Make popcorn"] },
  { id: "watch-party", title: "Long-distance watch party", emoji: "📺", category: "cozy", for: "any", remote: true, cost: 0, steps: ["Pick a film", "Sync on a call", "Count down and press play together"] },
  { id: "cook-off", title: "Cook the same recipe, apart or together", emoji: "🍝", category: "food", for: "any", remote: true, cost: 1, steps: ["Choose a recipe", "Shop the ingredients", "Cook on a video call", "Rate each other's plate"] },
  { id: "picnic", title: "Sunset picnic", emoji: "🧺", category: "outdoors", for: "any", cost: 1, steps: ["Pick a spot with a view", "Pack snacks and a blanket", "Bring a speaker"] },
  { id: "stargazing", title: "Stargazing night", emoji: "🌌", category: "outdoors", for: "date", cost: 0, steps: ["Check the forecast", "Find a dark spot", "Download a star map app", "Bring hot chocolate"] },
  { id: "paint-night", title: "Paint each other (badly)", emoji: "🎨", category: "creative", for: "any", remote: true, cost: 1, steps: ["Get paper and paints", "10 minutes each", "Reveal at the same time"] },
  { id: "thrift-challenge", title: "Thrift store outfit challenge", emoji: "🛍️", category: "adventure", for: "friends", cost: 1, steps: ["Set a small budget", "Pick outfits for each other", "Photoshoot after"] },
  { id: "board-games", title: "Board game tournament", emoji: "🎲", category: "games", for: "friends", cost: 0, steps: ["Each person brings a game", "Make a bracket", "Winner picks the next hangout"] },
  { id: "museum", title: "Museum date and café after", emoji: "🖼️", category: "adventure", for: "date", cost: 2, steps: ["Pick an exhibition", "Book tickets", "Find a café nearby"] },
  { id: "bake", title: "Bake something you've never made", emoji: "🧁", category: "food", for: "any", cost: 1, steps: ["Pick a recipe", "Buy ingredients", "Take photos of the disaster or triumph"] },
  { id: "karaoke", title: "Karaoke night", emoji: "🎤", category: "games", for: "friends", cost: 1, steps: ["Book a room or use YouTube at home", "Each picks a duet", "Vote on the best performance"] },
  { id: "sunrise-hike", title: "Sunrise hike", emoji: "🌄", category: "outdoors", for: "any", cost: 0, steps: ["Choose a trail", "Set alarms", "Pack breakfast"] },
  { id: "letters", title: "Write each other letters, read them aloud", emoji: "💌", category: "creative", for: "date", remote: true, cost: 0, steps: ["Write for 20 minutes", "Swap or read on a call"] },
  { id: "photo-walk", title: "Photo walk with a theme", emoji: "📸", category: "creative", for: "any", cost: 0, steps: ["Pick a theme (red things, doors, cats)", "Walk for an hour", "Make a strip in Hasbia from the best ones"] },
  { id: "game-night-online", title: "Online game night", emoji: "🕹️", category: "games", for: "any", remote: true, cost: 0, steps: ["Open the Hasbia Playground", "Play three games", "Loser plans the next one"] },
  { id: "food-tour", title: "Mini food tour of your neighbourhood", emoji: "🌮", category: "food", for: "friends", cost: 2, steps: ["Pick 3 spots", "Share one dish at each", "Rank them"] },
  { id: "spa-night", title: "At-home spa night", emoji: "🛁", category: "cozy", for: "any", cost: 1, steps: ["Face masks", "Candles and a playlist", "No phones for an hour"] },
  { id: "day-trip", title: "Spontaneous day trip", emoji: "🚗", category: "adventure", for: "any", cost: 2, steps: ["Pick a town within 2 hours", "Leave early", "No plan beyond lunch"] },
  { id: "question-night", title: "36 questions night", emoji: "💬", category: "cozy", for: "date", remote: true, cost: 0, steps: ["Find the 36 questions", "Take turns", "Finish with 4 minutes of eye contact"] },
  { id: "volunteer", title: "Volunteer together for a morning", emoji: "🤝", category: "adventure", for: "any", cost: 0, steps: ["Find a local shelter or clean-up", "Sign up", "Brunch after"] },
  { id: "dance-class", title: "Try a dance class", emoji: "💃", category: "adventure", for: "any", cost: 2, steps: ["Pick a style", "Book a beginner class", "Practise in the kitchen after"] },
  { id: "puzzle", title: "1000-piece puzzle marathon", emoji: "🧩", category: "cozy", for: "any", cost: 1, steps: ["Buy a puzzle", "Snacks and tea", "Frame it when done"] },
  { id: "playlist", title: "Make each other a playlist", emoji: "🎧", category: "creative", for: "any", remote: true, cost: 0, steps: ["10 songs each", "Add a note for each song", "Listen together"] },
  { id: "bowling", title: "Retro bowling night", emoji: "🎳", category: "games", for: "friends", cost: 1, steps: ["Book a lane", "Losers buy milkshakes"] },
];

export function suggestFor(vibe: string) {
  const preferred = vibe === "couple" || vibe === "long_distance" ? "date" : "friends";
  return [...IDEAS].sort((a, b) => {
    const score = (i: Idea) => (i.for === preferred ? 2 : i.for === "any" ? 1 : 0) + (vibe === "long_distance" && i.remote ? 2 : 0);
    return score(b) - score(a);
  });
}

export const COST_LABEL = ["Free", "Cheap", "A treat"] as const;
