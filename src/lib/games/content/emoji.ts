export interface EmojiPuzzle {
  emoji: string;
  answer: string;
  also?: string[]; // other accepted answers
  category: "film" | "song" | "food" | "phrase" | "place" | "thing";
}

export const EMOJI_PUZZLES: EmojiPuzzle[] = [
  { emoji: "🦁👑", answer: "The Lion King", also: ["lion king"], category: "film" },
  { emoji: "❄️👸", answer: "Frozen", category: "film" },
  { emoji: "🕷️🧑", answer: "Spider-Man", also: ["spiderman"], category: "film" },
  { emoji: "🧙‍♂️💍🌋", answer: "The Lord of the Rings", also: ["lord of the rings", "lotr"], category: "film" },
  { emoji: "🦖🏝️", answer: "Jurassic Park", category: "film" },
  { emoji: "🚢🧊💔", answer: "Titanic", category: "film" },
  { emoji: "🐠🔍", answer: "Finding Nemo", also: ["nemo"], category: "film" },
  { emoji: "👻🚫", answer: "Ghostbusters", category: "film" },
  { emoji: "🧸🤠🚀", answer: "Toy Story", category: "film" },
  { emoji: "🍫🏭", answer: "Charlie and the Chocolate Factory", also: ["chocolate factory"], category: "film" },
  { emoji: "🏠🎈👴", answer: "Up", category: "film" },
  { emoji: "🐀👨‍🍳", answer: "Ratatouille", category: "film" },
  { emoji: "🌧️☔💃", answer: "Singin' in the Rain", also: ["singing in the rain"], category: "film" },
  { emoji: "🍕", answer: "Pizza", category: "food" },
  { emoji: "🌭", answer: "Hot dog", also: ["hotdog"], category: "food" },
  { emoji: "🧈🍿", answer: "Butter popcorn", also: ["popcorn"], category: "food" },
  { emoji: "🍎🥧", answer: "Apple pie", category: "food" },
  { emoji: "🍓🍰", answer: "Strawberry shortcake", also: ["strawberry cake"], category: "food" },
  { emoji: "🐟🍟", answer: "Fish and chips", also: ["fish chips"], category: "food" },
  { emoji: "🥜🧈🍇🥪", answer: "Peanut butter and jelly sandwich", also: ["pbj", "peanut butter and jelly", "pb and j"], category: "food" },
  { emoji: "☁️9️⃣", answer: "Cloud nine", also: ["on cloud nine"], category: "phrase" },
  { emoji: "🌧️🐱🐶", answer: "Raining cats and dogs", category: "phrase" },
  { emoji: "🍰🚶", answer: "Piece of cake", also: ["cakewalk"], category: "phrase" },
  { emoji: "🐘🏠", answer: "Elephant in the room", category: "phrase" },
  { emoji: "🧊🔨", answer: "Break the ice", also: ["ice breaker", "icebreaker"], category: "phrase" },
  { emoji: "⏰🪰", answer: "Time flies", category: "phrase" },
  { emoji: "🌙🍯", answer: "Honeymoon", category: "phrase" },
  { emoji: "👀🍎", answer: "Apple of my eye", category: "phrase" },
  { emoji: "🗽🍎", answer: "New York", also: ["new york city", "nyc", "big apple"], category: "place" },
  { emoji: "🗼🥐", answer: "Paris", category: "place" },
  { emoji: "🦘🏖️", answer: "Australia", category: "place" },
  { emoji: "🍣🗻", answer: "Japan", also: ["tokyo"], category: "place" },
  { emoji: "🌉🌁", answer: "San Francisco", category: "place" },
  { emoji: "🎸👑", answer: "King of Rock", also: ["elvis", "elvis presley"], category: "song" },
  { emoji: "☔💜", answer: "Purple Rain", category: "song" },
  { emoji: "🌊🏄‍♂️🎶", answer: "Surfin' USA", also: ["surfin usa", "surfing usa"], category: "song" },
  { emoji: "👋🎶🌞", answer: "Here Comes the Sun", category: "song" },
  { emoji: "⭐✨🔅", answer: "Twinkle Twinkle Little Star", also: ["twinkle twinkle"], category: "song" },
  { emoji: "🔥🚒", answer: "Fire truck", also: ["fire engine", "firetruck"], category: "thing" },
  { emoji: "🌈🦄", answer: "Rainbow unicorn", also: ["unicorn"], category: "thing" },
];
