import { readFileSync } from "node:fs";

// Keep the bundled fonts' and code's notices in the standalone documents too.
export function notices(packages) {
  const texts = packages.map(name => {
    const file = "node_modules/" + name + "/LICENSE";
    return name + "\n" + readFileSync(file,"utf8").trim();
  });
  texts.push("Baldur’s Gate 3 artwork © Larian Studios and Wizards of the Coast. https://bg3.wiki/\n" +
    "52 illustrations generated for this sheet.\n" +
    "Medieval Cart by Remos. Bleed's Game Art - patreon.com/bleed\n" +
    "https://remos.itch.io/medieval-cart-isometric-top-down\n" +
    "CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\n" +
    "Transparent padding removed, resized and encoded as WebP.");
  return '<script type="text/plain" id="third-party-notices">\n' +
    texts.join("\n\n").replace(/<\/script/gi,"<\\/script") + "\n</script>";
}
export const fonts = ["@fontsource-variable/inter","@fontsource-variable/lora"];
