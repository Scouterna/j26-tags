-- Split the tag's denormalised metadata into two lookup tables.
--
-- Tag keeps only references; the group name and coordinates now live in
-- Group/Member and are resolved at read time. Neither reference is a foreign key on
-- purpose: a tag may be registered before the group/member import has run.
--
-- Tag."groupId" already exists and already holds the external group number, so it
-- stays exactly as it is — only "memberNo" is new. Existing data is carried over
-- where it can be: each distinct groupId becomes a Group row, taking the name and
-- coordinates from that group's most recently updated tag. Tags that had a group
-- name but no groupId (e.g. "Funktionär") cannot be migrated automatically — they
-- end up with both references null and need pointing at a group or member by hand.

-- CreateTable
CREATE TABLE "Group" (
    "groupId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,
    "updatedByName" TEXT,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("groupId")
);

-- CreateTable
CREATE TABLE "Member" (
    "memberNo" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,
    "updatedByName" TEXT,

    CONSTRAINT "Member_pkey" PRIMARY KEY ("memberNo")
);

-- AlterTable: the only genuinely new column on Tag.
ALTER TABLE "Tag" ADD COLUMN "memberNo" TEXT;

-- Backfill: one Group row per distinct groupId, using the most recently updated
-- tag of that group as the source of the name and coordinates.
INSERT INTO "Group" ("groupId", "name", "lat", "lng", "updatedAt")
SELECT DISTINCT ON ("groupId")
       "groupId", "group", "lat", "lng", CURRENT_TIMESTAMP
FROM "Tag"
WHERE "groupId" IS NOT NULL
ORDER BY "groupId", "updatedAt" DESC;

-- DropIndex (explicitly, before the column it covers disappears). Tag_groupId_idx
-- is deliberately left alone — that column survives.
DROP INDEX IF EXISTS "Tag_group_idx";

-- AlterTable: this metadata now lives in Group/Member.
ALTER TABLE "Tag" DROP COLUMN "group",
                  DROP COLUMN "lat",
                  DROP COLUMN "lng";

-- CreateIndex
CREATE INDEX "Tag_memberNo_idx" ON "Tag"("memberNo");

-- CreateIndex
CREATE INDEX "Group_name_idx" ON "Group"("name");
