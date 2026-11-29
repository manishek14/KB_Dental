import ZAI from "z-ai-web-dev-sdk";
import fs from "fs";

const DIR = "/home/z/my-project/public/images";

const jobs = JSON.parse(fs.readFileSync("/home/z/my-project/download/gen-jobs.json", "utf-8"));

async function main() {
  const zai = await ZAI.create();
  for (const job of jobs) {
    const out = `${DIR}/${job.out}`;
    if (fs.existsSync(out)) {
      console.log(`SKIP (exists): ${job.out}`);
      continue;
    }
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        const response = await zai.images.generations.create({
          prompt: job.prompt,
          size: job.size,
        });
        const base64 = response?.data?.[0]?.base64;
        if (!base64) throw new Error("no image data");
        fs.writeFileSync(out, Buffer.from(base64, "base64"));
        console.log(`OK: ${job.out} (${job.size})`);
        ok = true;
      } catch (err) {
        console.error(`Attempt ${attempt} failed for ${job.out}: ${err.message}`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    if (!ok) console.error(`FAILED: ${job.out}`);
  }
  console.log("ALL DONE");
}

main();
