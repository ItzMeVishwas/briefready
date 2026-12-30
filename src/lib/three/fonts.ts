/** The names of the page's fonts, once they are there. The words in a scene are drawn into textures, so they cannot arrive later. */
export async function loadFonts(): Promise<{ client: string; ui: string }> {
  const style = getComputedStyle(document.documentElement);
  const fonts = { client: style.getPropertyValue("--font-newsreader"), ui: style.getPropertyValue("--font-schibsted") };
  await Promise.allSettled([document.fonts.load(`400 84px ${fonts.client}`), document.fonts.load(`500 48px ${fonts.ui}`), document.fonts.load(`600 48px ${fonts.ui}`)]);
  return fonts;
}
