import ChunkFactory from "prismarine-chunk";
import { Vec3 } from "vec3";
import type { Client } from "minecraft-protocol";

interface ChunkLike {
  setBlockType(pos: Vec3, id: number): void;
  setBlockData(pos: Vec3, data: number): void;
  setSkyLight(pos: Vec3, light: number): void;
  setBiome(pos: Vec3, biome: number): void;
  getMask(): number;
  dump(): Buffer;
}
const Chunk = (ChunkFactory as unknown as (version: string) => new () => ChunkLike)("1.8");

export const TEST_MAP = {
  name: "Mini Castle",
  spawn: { x: 0.5, y: 66, z: 0.5 },
  floorY: 64,
  size: 64,
  beds: [
    { team: "red", symbol: "♥", x: -24, y: 72, z: 0 },
    { team: "red", symbol: "★", x: -24, y: 72, z: -18 },
    { team: "red", symbol: "■", x: -24, y: 72, z: 18 },
    { team: "blue", symbol: "♥", x: 24, y: 72, z: 0 },
    { team: "blue", symbol: "★", x: 24, y: 72, z: -18 },
    { team: "blue", symbol: "■", x: 24, y: 72, z: 18 },
  ],
  generators: [
    { kind: "diamond", x: -12, y: 66, z: -12 },
    { kind: "diamond", x: -12, y: 66, z: 12 },
    { kind: "diamond", x: 12, y: 66, z: -12 },
    { kind: "diamond", x: 12, y: 66, z: 12 },
    { kind: "emerald", x: 0, y: 67, z: 0 },
  ],
} as const;

// Minecraft 1.8 block ids.
const BLOCK = {
  stone: 1,
  grass: 2,
  cobblestone: 4,
  bedrock: 7,
  sand: 12,
  log: 17,
  leaves: 18,
  glass: 20,
  lapis: 22,
  bed: 26,
  wool: 35,
  gold: 41,
  iron: 42,
  brick: 45,
  obsidian: 49,
  diamond: 57,
  emerald: 133,
  redstone: 152,
  slime: 165,
} as const;

function blockAt(x: number, y: number, z: number): number {
  const { floorY } = TEST_MAP;

  // Bedrock foundation and patterned arena floor.
  if (y === floorY - 1) return BLOCK.bedrock;
  if (y === floorY) {
    if (Math.abs(x) <= 1 || Math.abs(z) <= 1) return BLOCK.sand;
    return (x + z) % 2 === 0 ? BLOCK.grass : BLOCK.stone;
  }

  // Outer walls.
  if ((Math.abs(x) === 31 || Math.abs(z) === 31) && y > floorY && y <= floorY + 4) {
    return y === floorY + 4 ? BLOCK.glass : BLOCK.cobblestone;
  }

  // Center wall with a tunnel gap, like Castle's middle wall.
  if (x === 0 && Math.abs(z) > 3 && y > floorY && y <= floorY + 6) {
    return y === floorY + 6 ? BLOCK.brick : BLOCK.cobblestone;
  }

  // Red and blue castles: platform, corner towers, and a bed on top.
  for (const side of [-1, 1]) {
    const centerX = side * 24;
    const baseBlock = side < 0 ? BLOCK.redstone : BLOCK.lapis;
    for (const centerZ of [-18, 0, 18]) {
      const dx = Math.abs(x - centerX);
      const dz = Math.abs(z - centerZ);
      if (dx <= 4 && dz <= 4 && y === floorY + 7) return BLOCK.wool;
      if (dx === 4 && dz === 4 && y > floorY && y <= floorY + 9) return baseBlock;
      if (dx <= 4 && dz === 4 && y === floorY + 8) return BLOCK.brick;
      if (dx === 4 && dz <= 4 && y === floorY + 8) return BLOCK.brick;
      if ((x === centerX || x === centerX + 1) && z === centerZ && y === floorY + 8)
        return BLOCK.bed;
      // Stairs up to each bed platform.
      if (z === centerZ && y > floorY && y <= floorY + 7) {
        const stairX = centerX - side * (11 - (y - floorY));
        if (x === stairX) return BLOCK.cobblestone;
      }
    }
    // Resource bank / shop markers and launch pads.
    if (x === side * 18 && z === 0 && y === floorY + 1) return BLOCK.gold;
    if (x === side * 18 && z === 2 && y === floorY + 1) return BLOCK.iron;
    if (x === side * 16 && z === 0 && y === floorY + 1) return BLOCK.slime;
  }

  // Diamond and emerald generators.
  for (const generator of TEST_MAP.generators) {
    if (x === generator.x && z === generator.z && y === generator.y) {
      return generator.kind === "diamond" ? BLOCK.diamond : BLOCK.emerald;
    }
    if (
      Math.abs(x - generator.x) <= 1 &&
      Math.abs(z - generator.z) <= 1 &&
      y === generator.y - 1
    ) {
      return BLOCK.obsidian;
    }
  }

  // A few trees for cover.
  for (const [treeX, treeZ] of [
    [-8, -20],
    [-8, 20],
    [8, -20],
    [8, 20],
  ]) {
    if (x === treeX && z === treeZ && y > floorY && y <= floorY + 4) return BLOCK.log;
    if (
      Math.abs(x - treeX) <= 2 &&
      Math.abs(z - treeZ) <= 2 &&
      y >= floorY + 4 &&
      y <= floorY + 5
    ) {
      return BLOCK.leaves;
    }
  }

  return 0;
}

function blockDataAt(x: number, y: number, z: number, block: number): number {
  // Wool team colors: red=14, blue=11.
  if (block === BLOCK.wool) return x < 0 ? 14 : 11;
  // Bed: head half needs the 0x8 flag; foot is plain. Single-block beds
  // render broken/invisible, so beds occupy two blocks along +x.
  if (block === BLOCK.bed) {
    const isHead = TEST_MAP.beds.some((bed) => bed.x + 1 === x && bed.y === y && bed.z === z);
    return isHead ? 8 : 0;
  }
  return 0;
}

export function buildTestMapChunks() {
  const chunks = [];
  for (let chunkX = -2; chunkX <= 1; chunkX++) {
    for (let chunkZ = -2; chunkZ <= 1; chunkZ++) {
      const chunk = new Chunk();
      for (let localX = 0; localX < 16; localX++) {
        for (let localZ = 0; localZ < 16; localZ++) {
          const worldX = chunkX * 16 + localX;
          const worldZ = chunkZ * 16 + localZ;
          for (let y = 0; y < 256; y++) {
            const block = blockAt(worldX, y, worldZ);
            if (block !== 0) {
              chunk.setBlockType(new Vec3(localX, y, localZ), block);
              const data = blockDataAt(worldX, y, worldZ, block);
              if (data !== 0) chunk.setBlockData(new Vec3(localX, y, localZ), data);
            }
            // Only light the playable band; lighting all 256 heights made
            // every chunk section "present" (196KB/chunk) and broke rendering.
            if (y >= 60 && y <= 95) chunk.setSkyLight(new Vec3(localX, y, localZ), 15);
          }
          chunk.setBiome(new Vec3(localX, 0, localZ), 1);
        }
      }
      chunks.push({ x: chunkX, z: chunkZ, chunk });
    }
  }
  return chunks;
}

const cachedChunks = buildTestMapChunks();

export function sendTestMap(client: Client): void {
  for (const { x, z, chunk } of cachedChunks) {
    client.write("map_chunk", {
      x,
      z,
      groundUp: true,
      bitMap: chunk.getMask(),
      chunkData: chunk.dump(),
    });
  }
}
