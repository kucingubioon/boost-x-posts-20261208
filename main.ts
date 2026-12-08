// Verifier for a make.fun Boost X entry (Node 22, standard library only).
//
// The entry itself is four quote posts on X, all from one public account
// (@sillyvanillapup), each quoting a different post of @makefunai from the
// bounty pool, each carrying make.fun / @makefunai and the play code
// makefun-pine-forest-thyme. The house reads POSTS.json from this repository
// and each post's reposts, quotes and likes from X; nothing this program
// writes is scored.
//
// What this program does: it reads POSTS.json from the repository root,
// checks that it is exactly the list form {"posts": [...]}, that every item
// is a well-formed X status address, that the ids are distinct, and that all
// four come from the same handle. It then copies POSTS.json to the output
// directory and writes a small deterministic validation report beside it.
// It finishes with exit code 0 on a valid list, and 1 (with a message on
// stderr) on an invalid one. It writes the same bytes on every run: no
// timestamps, no randomness, no network.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR
// stand in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// An X status address as X's Share button gives it: x.com or twitter.com,
// optional www. or mobile. prefix, /status/<digits> or /i/web/status/<digits>,
// with an optional query or fragment after it, which is read past.
const STATUS_URL =
  /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:i\/web\/status\/|[^/\s]+\/status\/)(\d+)(?:[?#].*)?$/;

type PostEntry = {
  url: string;
  handle: string;
  id: string;
};

function fail(message: string): never {
  console.error(`POSTS.json invalid: ${message}`);
  process.exit(1);
}

function parsePost(raw: unknown, index: number): PostEntry {
  if (typeof raw !== 'string') {
    fail(`posts[${index}] is not a string`);
  }
  const url = raw as string;
  const match = STATUS_URL.exec(url);
  if (match === null) {
    fail(`posts[${index}] is not an X status address: ${url}`);
  }
  const handleMatch = /^(?:https?:\/\/)(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([^/\s]+)\/status\//.exec(
    url,
  );
  const webMatch = /\/i\/web\/status\/(\d+)/.exec(url);
  const handle = handleMatch !== null ? handleMatch[1] : '';
  const id = match[1];
  if (webMatch !== null && handle === '') {
    fail(`posts[${index}] names no handle: ${url}`);
  }
  // X snowflake ids are 18-19 digits; anything shorter is not a status id.
  if (id.length < 18 || id.length > 19) {
    fail(`posts[${index}] has an implausible status id: ${id}`);
  }
  return { url, handle, id };
}

function main(): void {
  const postsPath = join(BOT_DIR, 'POSTS.json');
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(postsPath, 'utf8')) as unknown;
  } catch (err) {
    fail(`could not be read or parsed: ${(err as Error).message}`);
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    fail('top level must be an object of the form {"posts": [...]}');
  }
  const posts = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail('top level must hold a "posts" array');
  }
  if (posts.length < 1 || posts.length > 4) {
    fail(`holds ${posts.length} posts, expected 1 to 4`);
  }
  const entries = posts.map((raw, index) => parsePost(raw, index));
  const handles = new Set(entries.map((entry) => entry.handle));
  if (handles.size !== 1) {
    fail(`posts come from ${handles.size} handles, expected one`);
  }
  const ids = entries.map((entry) => entry.id);
  if (new Set(ids).size !== ids.length) {
    fail('a post is named twice');
  }
  const report = {
    format: 'boost-x-posts/validation/v1',
    count: entries.length,
    handle: entries[0].handle,
    posts: entries.map((entry) => ({ id: entry.id, url: entry.url })),
    valid: true,
  };
  mkdirSync(OUTPUT_DIR, { recursive: true });
  copyFileSync(postsPath, join(OUTPUT_DIR, 'POSTS.json'));
  writeFileSync(
    join(OUTPUT_DIR, 'validation.json'),
    `${JSON.stringify(report, null, 2)}\n`,
    'utf8',
  );
  console.log(
    `OK: ${entries.length} post(s) from @${entries[0].handle}, all distinct status addresses.`,
  );
}

main();
