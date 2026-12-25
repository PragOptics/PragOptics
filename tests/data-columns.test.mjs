// A table's rows as a table (src/account/dataColumns.js).
import assert from "node:assert/strict";
import { innerOf, whenOf, statusOf, labelOf, cellText, rowShape, headlineOf } from "../src/account/dataColumns.js";

// submission rows the way the public doors store them
const sub = (id, fields, extra = {}) => ({ key: id, updatedAt: "2026-11-02T16:00:00Z", size: 400, value: { id, installId: "6e1d99e5c54888d6", module: "contact-form", name: "Submit a Break-In", lane: "live", via: "form", at: "2026-11-02T15:23:39.088Z", fields, ...extra } });
const rows = [
  sub("sub-1", { name: "PragOptics Test", company: "PragOptics Test", email: "test@example.com", sector: "Manufacturing & Discrete", measuring: "Flow", product: "Water", issue: "It drifts.", text_ok: "yes", subject: "Break-In" }),
  sub("sub-2", { name: "Jane", email: "jane@example.com", sector: "Refining", measuring: "Level", product: "Crude", issue: "Noise." })
];
const shape = rowShape(rows);
assert.equal(shape.plain, false);
assert.deepEqual(shape.columns.map(c => c.key), ["name", "company", "email", "sector", "measuring", "product", "issue", "subject"], "every field, as the form asks for them; the form's consent mark and the platform's own keys stay out");
assert.equal(shape.more, 0);
assert.equal(shape.when, true);
assert.equal(shape.status, false);
assert.equal(innerOf(rows[0]).name, "PragOptics Test");
assert.equal(whenOf(rows[0]), "2026-11-02T15:23:39.088Z");
assert.equal(headlineOf(rows[1], shape), "Jane");

// a moderated table: Status shows; a pending row reads pending
const reviews = [
  sub("sub-r1", { name: "TNT", rating: "5", comment: "Great." }, { status: "approved" }),
  sub("sub-r2", { name: "PragOptics Test", rating: "5", comment: "Test." }, { status: "pending" })
];
const rs = rowShape(reviews);
assert.deepEqual(rs.columns.map(c => c.key), ["name", "rating", "comment"]);
assert.equal(rs.status, true);
assert.equal(statusOf(reviews[1]), "pending");

// a plain key/value table (no object): plain, no columns, When from updatedAt
const plain = [{ key: "k1", value: "hello", updatedAt: "2026-10-01T00:00:00Z" }, { key: "k2", value: 42, updatedAt: "2026-10-02T00:00:00Z" }];
const ps = rowShape(plain);
assert.equal(ps.plain, true);
assert.deepEqual(ps.columns, []);
assert.equal(ps.when, true);
assert.equal(headlineOf(plain[1], ps), "42");

// an object table without fields (a product): its own keys are the columns, all of them (2026-12-25: until then five, by the
// alphabet), what a product is called by first, the rest as the rows keep them; a column of numbers says so
const products = [{ key: "p1", value: { sku: "W-1", title: "Widget", price: 9.5, tags: ["a", "b"], stock: 3, vendor: "Acme", weight: 1 } }, { key: "p2", value: { sku: "W-2", title: "Gadget", price: "ask", stock: null, vendor: "Acme" } }];
const prs = rowShape(products);
assert.deepEqual(prs.columns, [{ key: "title", label: "Title" }, { key: "sku", label: "Sku" }, { key: "price", label: "Price" }, { key: "tags", label: "Tags" }, { key: "stock", label: "Stock", number: true }, { key: "vendor", label: "Vendor" }, { key: "weight", label: "Weight", number: true }]);
// a field only some rows have stands where those rows keep it, not at the end
assert.deepEqual(rowShape([{ key: "1", value: { item: "Van", loss: 1 } }, { key: "2", value: { item: "Door", place: "Side", loss: 2, note: "x" } }, { key: "3", value: { when: "noon", item: "Shed", empty: "" } }]).columns.map(c => c.key), ["when", "item", "place", "loss", "note"], "a field no row fills is no column");
// past forty the least carried ones are left to the opened row, and the shape says how many
const wide = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["f" + String(i).padStart(3, "0"), i]));
const ws = rowShape([{ key: "a", value: wide(45) }, { key: "b", value: Object.fromEntries(Object.entries(wide(45)).slice(4)) }]);
assert.equal(ws.columns.length, 40); assert.equal(ws.more, 5); assert.deepEqual([ws.columns[0].key, ws.columns[1].key, ws.columns.at(-1).key], ["f000", "f004", "f042"], "the field a row is called by, then the most carried ones");
// what is the platform's depends on whose row it is (2026-12-25): a freight quote's own "origin", a shipment's own "lane" were hidden with the platform's
const of = value => rowShape([{ key: "k", value }]);
assert.deepEqual(of({ installId: "i", module: "quote", origin: "https://a.test", at: "2026-11-02T15:23:39.088Z", status: "pending", fields: { origin: "Dallas", status: "new", lane: "I-45", hp: "", text_ok: "yes" } }).columns.map(c => c.label), ["Origin", "Status", "Lane"]);
assert.deepEqual(of({ id: 7, origin: "Dallas", lane: "I-45", via: "rail", module: "B", status: "late", at: "2026-11-02T15:23:39.088Z", fields: ["a"] }).columns.map(c => c.key), ["id", "origin", "lane", "via", "module", "fields"]);
assert.deepEqual(of({ installId: "i", id: "sub-9", module: "reviews", lane: "live", via: "form", origin: "x", at: "2026-11-02T15:23:39.088Z", name: "Ana" }).columns.map(c => c.key), ["name"], "a record a module wrote without fields");
// an "at", a "status" or a "mail" that is not the platform's kind of one is a field like any other
const own = of({ at: "Dock 3", status: 4, mail: "ana@example.test" });
assert.deepEqual(own.columns.map(c => c.key), ["at", "status", "mail"]); assert.deepEqual([own.when, own.status, own.mail], [false, false, false]);
assert.equal(whenOf({ key: "k", value: { at: "Dock 3" }, updatedAt: "2026-11-05T00:00:00Z" }), "2026-11-05T00:00:00Z");
// a row is called by its name, its email or its title before any other field, wherever in the row that stands
assert.equal(headlineOf({ key: "r9", value: { fields: { rating: "5", email: "a@b.test" } } }, rowShape([{ key: "r1", value: { fields: { rating: "5", name: "Ana", email: "x" } } }])), "a@b.test");
assert.equal(prs.when, false);
assert.equal(headlineOf(products[0], prs), "Widget");

assert.equal(labelOf("image_alt"), "Image alt");
assert.equal(labelOf("productId"), "Product id");
assert.equal(cellText(true), "yes");
assert.equal(cellText(["a", "b"]), "2 items");
assert.equal(cellText({ a: 1 }), "1 field");
assert.equal(cellText(null), "");
assert.deepEqual(rowShape([]), { plain: true, columns: [], more: 0, when: false, status: false, mail: false });
// the Mail column (2026-11-02, rowMail.js): on when any row says what became of its mail, in either generation of record
assert.equal(rowShape([{ key: "sub-1", value: { fields: { name: "Ana" }, mailHeld: "no-mailer" } }]).mail, true);
assert.equal(rowShape([{ key: "sub-2", value: { fields: { name: "Ana" }, mail: { team: { at: "2026-11-02T00:00:00Z" } } } }]).mail, true);
assert.equal(rowShape([{ key: "sub-3", value: { fields: { name: "Ana" } } }]).mail, false);
console.log("data-columns: ok");
