import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { generateReadinessPacket } from "../src/lib/readiness-packet";
import { hh001PacketFixture } from "../src/lib/readiness-packet.fixture";

const outputDirectory = resolve(".artifacts/readiness-packet-hh001");
const outputPath = resolve(outputDirectory, "HH-001-readiness-packet.pdf");
await mkdir(outputDirectory, { recursive: true });
const pdf = generateReadinessPacket(hh001PacketFixture());
await writeFile(outputPath, Buffer.from(pdf.output("arraybuffer")));
console.log(outputPath);
