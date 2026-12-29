"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { newest, numberIn, label } = require("../assets/js/build-notice.js");

test("after a merge the higher build counts", () => {
    assert.equal(newest([{ number: 76 }, { number: 78 }, { number: 77 }]).number, 78);
    assert.equal(newest([]), null);
    assert.equal(numberIn('push({ number: 76, time: "2026-12-24T19:15:00Z" });\npush({ number: 78, time: "" });'), 78);
});
test("an error page of the server is no newer build", () => {
    assert.equal(numberIn("<html>404</html>"), 0);
    assert.equal(numberIn(""), 0);
});
test("the file written by the hook is understood", () => {
    const text = fs.readFileSync(path.join(__dirname, "../assets/js/build-info.js"), "utf8"), window = {};
    require("node:vm").runInNewContext(text, { window: window });
    assert.equal(newest(window.InselBuilds).number, numberIn(text));
    assert.match(label(newest(window.InselBuilds)), /^Build \d+ · \d\d\.\d\d\.\d{4} \d\d:\d\d$/);
});
