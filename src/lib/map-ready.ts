/** Spinneren skjules først når både punktene og bakgrunnskartet er tegnet. */
export function canRevealMap(input: {
  dataReady: boolean;
  hasSource: boolean;
  tilesLoaded: boolean;
}): boolean {
  return input.dataReady && input.hasSource && input.tilesLoaded;
}
