import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { loadOccupationFiles } from "../scripts/data-tools.mjs";
import { createOccupationSearchRecords, defaultFilters, searchOccupations } from "../app/lib/search.ts";

const records = (await loadOccupationFiles(fileURLToPath(new URL("../", import.meta.url))))
  .map(({ value }) => value);
const index = createOccupationSearchRecords(records);
const updates = JSON.parse(await readFile(new URL("../data/updates.json", import.meta.url), "utf8"));
const batch = [
  ["orthoptist", "視能訓練士", "medical", "視野検査"],
  ["prosthetist-orthotist", "義肢装具士", "medical", "義足 採型"],
  ["piano-tuner", "ピアノ調律師", "arts", "整音 調律"],
  ["sign-language-interpreter", "手話通訳者", "other", "手話通訳士"],
  ["printing-press-operator", "印刷オペレーター", "manufacturing", "印刷機オペレーター"],
  ["bookbinding-operator", "製本オペレーター", "manufacturing", "製本工"],
  ["dry-cleaner", "クリーニング師", "other", "しみ抜き"],
  ["barber", "理容師", "hospitality", "理髪師"],
  ["railway-track-worker", "鉄道保線員", "transport", "保線作業員"],
  ["airport-ground-staff", "空港グランドスタッフ", "transport", "空港旅客係員"],
];

test("12月の追加10職が更新情報と検索結果にそろい、図鑑番号と分類を保持する", () => {
  const date = "2026-12-29";
  const update = updates.find(({ id }) => id === date + "-occupation-expansion");
  assert.equal(update?.date, date);
  assert.match(update.summary, /270職/);
  assert.equal(records.filter(({ publishedAt }) => publishedAt === date).length, 10);
  for (const [i, [slug, name, category, query]] of batch.entries()) {
    const item = records.find((record) => record.slug === slug);
    assert.equal(item.id, "occ-" + (261 + i));
    assert.equal(item.name, name);
    assert.equal(item.publishedAt, date);
    assert.ok(update.changes.some(({ description }) => description.includes(name)), name);
    assert.equal(new Set(item.sources.map(({ url }) => url)).size, item.sources.length);
    assert.ok(item.sources.some(({ type }) => type === "government"));
    const matches = searchOccupations(index, { ...defaultFilters, category, query, sort: "relevance" });
    assert.ok(matches.some((record) => record.slug === slug), query);
  }
});

test("専門分野が近い職業を作業内容・技能・時代・場所で区別する", () => {
  const search = (filters) => searchOccupations(index, { ...defaultFilters, ...filters })
    .map(({ slug }) => slug);
  assert.deepEqual(search({ category: "manufacturing", skills: ["製本"], query: "丁合" }), ["bookbinding-operator"]);
  assert.deepEqual(search({ category: "transport", query: "保線", eras: ["showa"], regions: ["mountain"], situations: ["disaster"] }), ["railway-track-worker"]);
  assert.ok(search({ situations: ["aviation"], regions: ["space"], query: "乗り継ぎ" }).includes("airport-ground-staff"));
  assert.ok(!search({ situations: ["aviation"], query: "手話通訳者" }).includes("sign-language-interpreter"));
  const sign = records.find(({ slug }) => slug === "sign-language-interpreter");
  assert.ok(!sign.aliases.includes("手話通訳士"));
  assert.match(sign.overview.qualifications.join(""), /試験に合格.*登録.*手話通訳士/);
});
