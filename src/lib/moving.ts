export function moveMany<T>(list: T[], from: number[], to: number): T[] {
  const gone = new Set(from);
  const taken = [...gone].sort((a, b) => a - b).flatMap((i) => (i in list ? [list[i]] : []));
  const before = list.filter((_, i) => i < to && !gone.has(i));
  const after = list.filter((_, i) => i >= to && !gone.has(i));
  return [...before, ...taken, ...after];
}

export function doubles<T extends { id: string; title: string; artists: { name: string }[] }>(
  list: T[],
): number[] {
  const ids = new Set<string>();
  const words = new Set<string>();
  const plain = (text: string) =>
    text
      .normalize("NFKD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  return list.flatMap((s, i) => {
    const word = `${plain(s.title)}|${plain(s.artists[0]?.name ?? "")}`;
    const twice = ids.has(s.id) || (word.length > 3 && words.has(word));
    ids.add(s.id);
    words.add(word);
    return twice ? [i] : [];
  });
}
