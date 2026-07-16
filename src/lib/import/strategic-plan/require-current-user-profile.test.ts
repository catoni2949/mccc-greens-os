import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  PROFILE_SETUP_REQUIRED_CODE,
  PROFILE_SETUP_REQUIRED_MESSAGE,
  currentUserProfileExists,
  profileSetupRequiredBody,
} from "./require-current-user-profile";

function mockSupabase(result: {
  data: { id: string } | null;
  error: { message: string } | null;
}) {
  const eqCalls: Array<[string, string]> = [];
  const maybeSingle = async () => result;
  const select = () => ({
    eq: (col: string, value: string) => {
      eqCalls.push([col, value]);
      return { maybeSingle };
    },
  });
  const from = (table: string) => {
    assert.equal(table, "profiles");
    return {
      select: (columns: string) => {
        assert.equal(columns, "id");
        return select();
      },
    };
  };
  return {
    client: { from } as never,
    eqCalls,
  };
}

test("profileSetupRequiredBody is fail-closed and non-confidential", () => {
  const body = profileSetupRequiredBody();
  assert.equal(body.code, PROFILE_SETUP_REQUIRED_CODE);
  assert.equal(body.error, PROFILE_SETUP_REQUIRED_MESSAGE);
  const serialized = JSON.stringify(body);
  assert.ok(!serialized.includes("@"));
  assert.ok(!serialized.includes("email"));
  assert.ok(!serialized.includes("user_metadata"));
});

test("currentUserProfileExists returns true for matching own id", async () => {
  const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const { client, eqCalls } = mockSupabase({
    data: { id: userId },
    error: null,
  });
  assert.equal(await currentUserProfileExists(client, userId), true);
  assert.deepEqual(eqCalls, [["id", userId]]);
});

test("currentUserProfileExists returns false when profile is missing", async () => {
  const userId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const { client } = mockSupabase({ data: null, error: null });
  assert.equal(await currentUserProfileExists(client, userId), false);
});

test("currentUserProfileExists throws on query error", async () => {
  const userId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const { client } = mockSupabase({
    data: null,
    error: { message: "boom" },
  });
  await assert.rejects(
    () => currentUserProfileExists(client, userId),
    (err: unknown) => {
      assert.equal((err as { message: string }).message, "boom");
      return true;
    }
  );
});

test("ingest route uses profile guard before mutations and no longer upserts", () => {
  const route = fs.readFileSync(
    path.join(
      process.cwd(),
      "src/app/api/import/strategic-plan/ingest/route.ts"
    ),
    "utf8"
  );
  assert.match(route, /currentUserProfileExists/);
  assert.match(route, /profileSetupRequiredBody/);
  assert.doesNotMatch(route, /\.upsert\(/);
  assert.doesNotMatch(route, /ignoreDuplicates/);

  const guardIndex = route.indexOf("currentUserProfileExists");
  const extractIndex = route.indexOf("extractStrategicPlanPdfText(bytes)");
  const uploadIndex = route.indexOf(".upload(");
  const insertDocIndex = route.indexOf(
    '.from("strategic_plan_documents").insert'
  );
  assert.ok(guardIndex > 0);
  assert.ok(extractIndex > guardIndex);
  assert.ok(uploadIndex > guardIndex);
  assert.ok(insertDocIndex > guardIndex);
});
