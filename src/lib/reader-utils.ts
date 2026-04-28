
export const getOrpIndex = (word: string): number => {
  const length = word.length;
  if (length <= 1) return 0;
  if (length <= 5) return 1;
  if (length <= 9) return 2;
  if (length <= 13) return 3;
  return 4;
};

export const splitWord = (word: string) => {
  const orpIndex = getOrpIndex(word);
  return {
    left: word.substring(0, orpIndex),
    orp: word[orpIndex] || '',
    right: word.substring(orpIndex + 1),
  };
};

export const cleanText = (text: string): string[] => {
  return text
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(w => w.length > 0);
};

export const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};
