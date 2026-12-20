import { readFileSync } from "node:fs";

// Keep the bundled fonts' and code's notices in the standalone documents too.
export function notices(packages) {
  const texts = packages.map(name => {
    const file = "node_modules/" + name + "/LICENSE";
    return name + "\n" + readFileSync(file,"utf8").trim();
  });
  return '<script type="text/plain" id="third-party-notices">\n' +
    texts.join("\n\n").replace(/<\/script/gi,"<\\/script") + "\n</script>";
}
export const fonts = ["@fontsource-variable/inter","@fontsource-variable/lora"];
