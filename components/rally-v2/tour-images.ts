// Keep at most the next stop in memory. Hand the decoded image directly to
// Three, even when a browser won't coalesce the loader's CORS request.
const ready = new Map<string, HTMLImageElement>();
const trees: Record<string, string[]> = {
  Corsica: ["spruce", "maple"],
  Sweden: ["frost"],
  Scotland: ["spruce"],
  Japan: ["spruce", "sakura"],
};

export function warmTourImages(place: string) {
  ready.clear();
  if (
    window.matchMedia("(prefers-reduced-data: reduce)").matches ||
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData
  )
    return;

  let active = true;
  for (const key of [
    "loading/" + place.toLowerCase(),
    ...(trees[place] ?? []),
  ]) {
    const image = new Image();
    const url = "/rally-v2/" + key + ".webp";
    image.fetchPriority = "low";
    image.decoding = "async";
    image.src = url;
    if (image.decode)
      void image
        .decode()
        .then(() => {
          if (active && !key.startsWith("loading/")) ready.set(url, image);
        })
        .catch(() => {});
  }
  // Stage construction follows unmount. Leave completed images available to
  // the next loader, but never accept a late arrival from an earlier stop.
  return () => {
    active = false;
  };
}

export function takeTourImage(url: string) {
  const image = ready.get(url);
  ready.delete(url);
  return image;
}
