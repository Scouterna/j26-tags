-- Split the tag's denormalised metadata into two lookup tables.
--
-- Tag keeps only references (groupNo, memberNo); the group name and coordinates now
-- live in Group/Member and are resolved at read time. Neither reference is a foreign
-- key on purpose: a tag may be registered before the group/member import has run.
--
-- Existing data is carried over where it can be: each distinct groupId becomes a
-- Group row, taking the name and coordinates from that group's most recently updated
-- tag. Tags that had a group name but no groupId (e.g. "Funktionär") cannot be
-- migrated automatically — they end up with both references null and need to be
-- pointed at a group or member by hand.

-- CreateTable
CREATE TABLE "Group" (
    "groupNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedBy" TEXT,
    "updatedByName" TEXT,

    CONSTRAINT "Group_pkey" PRIMARY KEY ("groupNo")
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

-- AlterTable: add the reference columns before the old ones go away.
ALTER TABLE "Tag" ADD COLUMN "groupNo" TEXT;
ALTER TABLE "Tag" ADD COLUMN "memberNo" TEXT;

-- Backfill: one Group row per distinct groupId, using the most recently updated
-- tag of that group as the source of the name and coordinates.
INSERT INTO "Group" ("groupNo", "name", "lat", "lng", "updatedAt")
SELECT DISTINCT ON ("groupId")
       "groupId", "group", "lat", "lng", CURRENT_TIMESTAMP
FROM "Tag"
WHERE "groupId" IS NOT NULL
ORDER BY "groupId", "updatedAt" DESC;

-- Backfill: point each tag at its group.
UPDATE "Tag" SET "groupNo" = "groupId" WHERE "groupId" IS NOT NULL;

-- DropIndex (explicitly, before the columns they cover disappear)
DROP INDEX IF EXISTS "Tag_group_idx";
DROP INDEX IF EXISTS "Tag_groupId_idx";

-- AlterTable: the metadata now lives in Group/Member.
ALTER TABLE "Tag" DROP COLUMN "group",
                  DROP COLUMN "groupId",
                  DROP COLUMN "lat",
                  DROP COLUMN "lng";

-- CreateIndex
CREATE INDEX "Tag_groupNo_idx" ON "Tag"("groupNo");

-- CreateIndex
CREATE INDEX "Tag_memberNo_idx" ON "Tag"("memberNo");

-- CreateIndex
CREATE INDEX "Group_name_idx" ON "Group"("name");
