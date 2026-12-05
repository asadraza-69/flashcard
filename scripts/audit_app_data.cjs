#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const text = (file) => fs.readFileSync(path.join(root, file), "utf8");
const exists = (file) => fs.existsSync(path.join(root, file));
const ctx = { window: {} };

for (const file of ["data/vocabulary.js", "data/fokus-vocabulary.js", "data/card-meanings.js"]) {
  vm.runInNewContext(text(file), ctx, { filename: file });
}
const { BERUF_VOCAB: legacy, FOKUS_VOCAB: fokus, BERUF_CARD_MEANINGS: meanings } = ctx.window;
const books = [...legacy.meta.books, fokus.book];
const bookMap = new Map(books.map((book) => [book.id, new Map(book.chapters.map(({ number, count }) => [number, count]))]));
const cards = [...legacy.words, ...fokus.words];
const ids = new Set(cards.map(({ id }) => id));
assert.equal(ids.size, cards.length, "Duplicate card IDs");

const counts = new Map();
const cardsByBook = new Map(books.map(({ id }) => [id, new Set()]));
let recordings = 0;
const hasText = (value) => typeof value === "string" && value.trim().length > 0;
const auditSentence = (example, source, id) => {
  assert(hasText(example), `Missing example: ${id}`);
  assert(!/[�]|\b(?:praktikabJe|fiir|Arbeitneh mende)\b/u.test(example), `OCR residue: ${id}`);
  if (!source) return;
  assert.equal(source.text, example, `Example source mismatch: ${id}`);
  assert(hasText(source.answer) && example.includes(source.answer), `Invalid cloze answer: ${id}`);
  if (source.url) assert.equal(new URL(source.url).protocol, "https:", `Invalid source link: ${id}`);
};

for (const word of cards) {
  assert(hasText(word.german) && hasText(word.english), `Missing headword or fallback: ${word.id}`);
  auditSentence(word.example, word.exampleSource, word.id);
  if (word.hasRecording !== false) {
    assert(exists(`assets/audio/de-DE-ConradNeural/${word.id}.mp3`), `Missing audio file: ${word.id}`);
    recordings++;
  }
  const placements = [...word.occurrences, ...(fokus.occurrences[word.id] || [])];
  assert(placements.length, `Missing placement: ${word.id}`);
  for (const { bookId, chapter } of placements) {
    assert(bookMap.get(bookId)?.has(chapter), `Unknown book/chapter for ${word.id}`);
    cardsByBook.get(bookId).add(word.id);
    const key = `${bookId}/${chapter}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
}
for (const book of books) {
  assert.equal(book.count, cardsByBook.get(book.id).size, book.id);
  for (const { number, count } of book.chapters) assert.equal(counts.get(`${book.id}/${number}`), count, book.id + "/" + number);
}
for (const [id, source] of Object.entries(fokus.sharedExamples)) {
  assert(fokus.occurrences[id] && ids.has(id), `Invalid shared example: ${id}`);
  auditSentence(source.text, source, id);
}
assert.deepEqual(Object.keys(meanings).sort(), ["de", "fa", "hi", "pt-BR", "ru", "uk", "ur", "zh-Hans"]);

const html = text("index.html");
const worker = text("service-worker.js");
const shell = worker.split("const APP_SHELL = [")[1].split("];")[0];
for (const [, url] of shell.matchAll(/"(\.\/[^"]*)"/g)) assert(exists(url.split("?")[0]), `Missing precache file: ${url}`);
for (const [, url] of html.matchAll(/(?:src|href)="([^"]+\?v=\d+)"/g)) assert(shell.includes(`"./${url}"`), `Cache version mismatch: ${url}`);
for (const { src } of JSON.parse(text("manifest.webmanifest")).icons) assert(exists(src), `Missing PWA icon: ${src}`);

console.log(`${cards.length} unique cards, ${books.length} books, ${counts.size} chapter placements, ${recordings} enabled audio files, and versioned PWA assets verified.`);
