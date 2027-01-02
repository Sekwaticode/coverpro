/** Rules for images and links in profiles. Run: npm test */
import assert from "node:assert/strict";
import { test } from "node:test";
import { keepOwnImage, optionalLink } from "../src/utils/profile-input.js";
import { isActiveContent } from "../src/utils/uploaded-files.js";

const own = [{ imageId: "mine", url: "https://ik.imagekit.io/x/mine.png" }];

test("a kept image is the owner's own, with the stored address", () => {
  assert.deepEqual(keepOwnImage("mine", own), own[0]);
});

test("someone else's image id is refused, so it can't be deleted through a profile", () => {
  for (const id of ["theirs", "", undefined]) {
    assert.throws(() => keepOwnImage(id, own), { statusCode: 400 });
  }
  assert.throws(() => keepOwnImage("mine", []), { statusCode: 400 });
});

test("links are web addresses only", () => {
  assert.equal(optionalLink("", "Link"), null);
  assert.equal(optionalLink(undefined, "Link"), null);
  assert.equal(optionalLink(" https://example.com/a?b=1 ", "Link"), "https://example.com/a?b=1");
  assert.equal(optionalLink("example.com/work", "Link"), "https://example.com/work");
  for (const bad of ["javascript:alert(1)", "JaVaScript:alert(1)", "data:text/html,x", "file:///etc", "not a link"]) {
    assert.throws(() => optionalLink(bad, "Link"), { statusCode: 400 }, bad);
  }
});

test("chat attachments a browser would run count as active content", () => {
  assert.ok(isActiveContent("x.html", "image/png"));
  assert.ok(isActiveContent("x.png", "image/svg+xml"));
  assert.ok(!isActiveContent("x.pdf", "application/pdf"));
});
