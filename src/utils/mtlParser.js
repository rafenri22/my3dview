export function parseMTLForTextures(mtlContent) {
  const textureNames = new Set();
  const lines = mtlContent.split("\n");

  const textureKeywords = [
    "map_Ka", // ambient texture
    "map_Kd", // diffuse texture
    "map_Ks", // specular texture
    "map_Ns", // specular highlight texture
    "map_d", // alpha texture
    "map_bump", // bump map
    "bump", // bump map
    "disp", // displacement map
    "decal", // decal texture
    "refl", // reflection map
  ];

  for (const line of lines) {
    const trimmedLine = line.trim();

    for (const keyword of textureKeywords) {
      if (trimmedLine.startsWith(keyword)) {
        const parts = trimmedLine.split(/\s+/);
        if (parts.length > 1) {
          const texturePath = parts[parts.length - 1];
          const fileName = texturePath.split(/[\\/]/).pop();
          textureNames.add(fileName);
        }
        break;
      }
    }
  }

  return Array.from(textureNames);
}
