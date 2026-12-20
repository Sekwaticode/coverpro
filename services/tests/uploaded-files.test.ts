/** Rules for uploaded work and dispute evidence. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { filesFrom } from "../src/utils/uploaded-files.js";

const file = (fileName: string, mimeType: string, bytes = 5) => ({
  fileName,
  fileUrl: `data:${mimeType};base64,${Buffer.alloc(bytes, "a").toString("base64")}`,
});
const MB = 1024 * 1024;

test("type and size come from the file itself", () => {
  const [stored] = filesFrom({ files: [{ ...file("work.png", "image/png"), fileSize: 1 }] });
  assert.equal(stored!.fileSize, 5);
  assert.equal(stored!.mimeType, "image/png");
  assert.deepEqual(filesFrom({}), []);
});

test("office documents and zips are allowed", () => {
  const docx = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  assert.equal(filesFrom({ files: [file("a.docx", docx), file("b.zip", "application/zip")] }).length, 2);
});

test("links and files a browser would run are refused", () => {
  for (const bad of [
    { fileName: "x.png", fileUrl: "https://example.com/x.png" },
    { fileName: "x.png", fileUrl: "javascript:alert(1)" },
    file("x.html", "text/html"),
    file("x.svg", "image/svg+xml"),
    file("x.html", "image/png"),
    file("", "image/png"),
  ]) {
    assert.throws(() => filesFrom({ files: [bad] }));
  }
});

test("count and size limits", () => {
  assert.throws(() => filesFrom({ files: Array(6).fill(file("a.png", "image/png")) }), /up to 5/);
  assert.throws(() => filesFrom({ files: [file("a.zip", "application/zip", 5 * MB + 1)] }), /5 MB/);
  assert.throws(() => filesFrom({ files: Array(4).fill(file("a.zip", "application/zip", 4 * MB)) }), /14 MB/);
});
